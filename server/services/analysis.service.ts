/**
 * Portfolio analysis service.
 *
 * Orchestrates the end-to-end flow:
 *   1. Load portfolio data + investor profile
 *   2. Build analysis input context
 *   3. Call the report generator
 *   4. Persist the report to the database
 *   5. Return the completed report
 */

import { NotFoundError, AppError } from "@/lib/errors";
import { getReportGenerator, getGeneratorName, isRealGeneratorAvailable } from "@/lib/analysis/generator";
import type {
  AnalysisInput,
  HoldingContext,
  InvestorProfileContext,
  PortfolioContext,
  NewsItem,
  FilingItem,
  EarningsItem,
  SuperinvestorContext,
} from "@/lib/analysis/types";
import { AnalysisProviderError } from "@/lib/analysis/types";
import { getSuperinvestorConsensusContext } from "@/lib/superinvestors/analysis-context";
import { portfolioRepository } from "@/server/repositories/portfolio.repository";
import { investmentProfileRepository } from "@/server/repositories/investment-profile.repository";
import { aiReportRepository } from "@/server/repositories/ai-report.repository";
import { enrichmentService, type PortfolioView } from "./enrichment.service";
import { newsService } from "./news.service";
import { filingsService } from "./filings.service";
import { earningsService } from "./earnings.service";
import { auditService } from "@/server/services/audit.service";
import { userRepository } from "@/server/repositories/user.repository";
import type { AIReport, UserInvestmentProfile } from "@prisma/client";

// ---------------------------------------------------------------------------
// View types for the frontend
// ---------------------------------------------------------------------------

export type HoldingVerdict =
  | "BUY"
  | "ACCUMULATE"
  | "HOLD"
  | "TRIM"
  | "SELL"
  | "WATCH";

export type ConvictionLevel = "HIGH" | "MEDIUM" | "LOW";

export type HoldingRecommendation = {
  ticker: string;
  action: "CONSIDER_SELLING" | "CONSIDER_REDUCING" | "HOLD" | "CONSIDER_ADDING";
  reason: string;
  verdict?: HoldingVerdict;
  conviction?: ConvictionLevel;
  thesis?: string;
  bullCase?: string[];
  bearCase?: string[];
  catalysts?: string[];
  recentDevelopments?: string[];
  risks?: string[];
  todoItems?: string[];
  earningsHighlight?: {
    lastReportDate?: string;
    lastReportPeriod?: string;
    surpriseLabel?: "BEAT" | "MET" | "MISSED" | "UNKNOWN";
    surprisePct?: number;
    story?: string;
    nextReportDate?: string;
    nextWatchPoints?: string[];
  };
};

export type AdditionSuggestion = {
  /** Omitted in older stored reports */
  ticker?: string;
  suggestion: string;
  rationale: string;
};

export type ActionPlanView = {
  holdingsToReview?: HoldingRecommendation[];
  potentialAdditions?: AdditionSuggestion[];
  rebalancingSteps?: string[];
};

export type ReportView = {
  id: string;
  portfolioId: string | null;
  status: string;
  summary: string | null;
  strengths: string[];
  risks: string[];
  opportunities: string[];
  suggestedActions: string[];
  followUpQuestions: string[];
  actionPlan: ActionPlanView | null;
  modelUsed: string | null;
  generatedAt: Date | null;
  createdAt: Date;
};

export type InvestorProfileView = {
  id: string;
  riskTolerance: string;
  investmentHorizon: string;
  investmentGoal: string;
  assetPreference: string;
  preferredRegions: string[];
  preferredSectors: string[];
  avoidedSectors: string[];
  notes: string | null;
  strategyMessage: string | null;
  updatedAt: Date;
};

// ---------------------------------------------------------------------------
// Converters
// ---------------------------------------------------------------------------

function toReportView(report: AIReport): ReportView {
  // Extract actionPlan from rawJson if available
  let actionPlan: ActionPlanView | null = null;
  if (report.rawJson && typeof report.rawJson === "object") {
    const raw = report.rawJson as Record<string, unknown>;
    if (raw.actionPlan && typeof raw.actionPlan === "object") {
      const plan = raw.actionPlan as Record<string, unknown>;
      const stringArray = (v: unknown): string[] | undefined =>
        Array.isArray(v)
          ? (v as unknown[]).map((x) => String(x)).filter((s) => s.trim().length > 0)
          : undefined;

      actionPlan = {
        holdingsToReview: Array.isArray(plan.holdingsToReview)
          ? (plan.holdingsToReview as Record<string, unknown>[]).map((h) => ({
              ticker: String(h.ticker ?? ""),
              action: h.action as HoldingRecommendation["action"],
              reason: String(h.reason ?? ""),
              verdict:
                typeof h.verdict === "string"
                  ? (h.verdict as HoldingVerdict)
                  : undefined,
              conviction:
                typeof h.conviction === "string"
                  ? (h.conviction as ConvictionLevel)
                  : undefined,
              thesis:
                typeof h.thesis === "string" && h.thesis.trim().length > 0
                  ? String(h.thesis)
                  : undefined,
              bullCase: stringArray(h.bullCase),
              bearCase: stringArray(h.bearCase),
              catalysts: stringArray(h.catalysts),
              recentDevelopments: stringArray(h.recentDevelopments),
              risks: stringArray(h.risks),
              todoItems: stringArray(h.todoItems) ?? [],
              earningsHighlight: (() => {
                const e = h.earningsHighlight;
                if (!e || typeof e !== "object") return undefined;
                const eo = e as Record<string, unknown>;
                const surprise =
                  typeof eo.surpriseLabel === "string"
                    ? (eo.surpriseLabel as "BEAT" | "MET" | "MISSED" | "UNKNOWN")
                    : undefined;
                return {
                  lastReportDate:
                    typeof eo.lastReportDate === "string"
                      ? eo.lastReportDate
                      : undefined,
                  lastReportPeriod:
                    typeof eo.lastReportPeriod === "string"
                      ? eo.lastReportPeriod
                      : undefined,
                  surpriseLabel: surprise,
                  surprisePct:
                    typeof eo.surprisePct === "number"
                      ? eo.surprisePct
                      : undefined,
                  story:
                    typeof eo.story === "string" && eo.story.trim().length > 0
                      ? eo.story
                      : undefined,
                  nextReportDate:
                    typeof eo.nextReportDate === "string"
                      ? eo.nextReportDate
                      : undefined,
                  nextWatchPoints: stringArray(eo.nextWatchPoints),
                };
              })(),
            }))
          : undefined,
        potentialAdditions: Array.isArray(plan.potentialAdditions)
          ? (plan.potentialAdditions as AdditionSuggestion[])
          : undefined,
        rebalancingSteps: Array.isArray(plan.rebalancingSteps)
          ? (plan.rebalancingSteps as string[])
          : undefined,
      };
    }
  }

  return {
    id: report.id,
    portfolioId: report.portfolioId,
    status: report.status,
    summary: report.summary,
    strengths: (report.strengths as string[] | null) ?? [],
    risks: (report.risks as string[] | null) ?? [],
    opportunities: (report.opportunities as string[] | null) ?? [],
    suggestedActions: (report.suggestedActions as string[] | null) ?? [],
    followUpQuestions: (report.followUpQuestions as string[] | null) ?? [],
    actionPlan,
    modelUsed: report.modelUsed,
    generatedAt: report.generatedAt,
    createdAt: report.createdAt,
  };
}

function toProfileView(profile: UserInvestmentProfile): InvestorProfileView {
  return {
    id: profile.id,
    riskTolerance: profile.riskTolerance,
    investmentHorizon: profile.investmentHorizon,
    investmentGoal: profile.investmentGoal,
    assetPreference: profile.assetPreference,
    preferredRegions: profile.preferredRegions,
    preferredSectors: profile.preferredSectors,
    avoidedSectors: profile.avoidedSectors,
    notes: profile.notes,
    strategyMessage: profile.strategyMessage,
    updatedAt: profile.updatedAt,
  };
}

function portfolioViewToContext(view: PortfolioView): PortfolioContext {
  const holdings: HoldingContext[] = view.holdings.map((h) => ({
    symbol: h.symbol,
    name: h.name,
    type: h.type as HoldingContext["type"],
    sector: h.sector,
    quantity: h.quantity,
    averageCost: h.averageCost,
    currentPrice: h.currentPrice,
    marketValue: h.marketValue,
    costBasis: h.costBasis,
    unrealizedGainLoss: h.unrealizedGainLoss,
    unrealizedGainLossPct: h.unrealizedGainLossPct,
    weight: h.weight,
    isEnriched: h.isEnriched,
  }));

  // Compute sector allocation with weights
  const sectorAllocation = view.sectorAllocation.map((s) => ({
    name: s.name,
    value: s.value,
    weight: view.totalValue && view.totalValue > 0 ? s.value / view.totalValue : 0,
  }));

  // Compute type allocation
  const typeMap = new Map<string, number>();
  for (const h of holdings) {
    typeMap.set(h.type, (typeMap.get(h.type) ?? 0) + (h.marketValue ?? 0));
  }
  const typeAllocation = Array.from(typeMap.entries())
    .map(([type, value]) => ({
      type,
      value,
      weight: view.totalValue && view.totalValue > 0 ? value / view.totalValue : 0,
    }))
    .sort((a, b) => b.value - a.value);

  return {
    id: view.id,
    name: view.name,
    totalValue: view.totalValue,
    totalCost: view.totalCost,
    totalGain: view.totalGain,
    totalGainPct: view.totalGainPct,
    lastEnrichedAt: view.lastEnrichedAt,
    holdingCount: view.holdingCount,
    holdings,
    sectorAllocation,
    typeAllocation,
  };
}

function dbProfileToContext(
  profile: UserInvestmentProfile,
): InvestorProfileContext {
  return {
    riskTolerance: profile.riskTolerance,
    investmentHorizon: profile.investmentHorizon,
    investmentGoal: profile.investmentGoal,
    assetPreference: profile.assetPreference,
    preferredRegions: profile.preferredRegions,
    preferredSectors: profile.preferredSectors,
    avoidedSectors: profile.avoidedSectors,
    notes: profile.notes,
    strategyMessage: profile.strategyMessage,
  };
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export const analysisService = {
  // ─────────────────────────────────────────────────────────────────────────
  // Investor profile
  // ─────────────────────────────────────────────────────────────────────────

  async getInvestorProfile(userId: string): Promise<InvestorProfileView | null> {
    const profile = await investmentProfileRepository.findByUserId(userId);
    return profile ? toProfileView(profile) : null;
  },

  async upsertInvestorProfile(
    userId: string,
    data: {
      riskTolerance?: string;
      investmentHorizon?: string;
      investmentGoal?: string;
      assetPreference?: string;
      preferredRegions?: string[];
      preferredSectors?: string[];
      avoidedSectors?: string[];
      notes?: string | null;
      strategyMessage?: string | null;
    },
  ): Promise<InvestorProfileView> {
    const profile = await investmentProfileRepository.upsert(userId, {
      riskTolerance: data.riskTolerance as any,
      investmentHorizon: data.investmentHorizon as any,
      investmentGoal: data.investmentGoal as any,
      assetPreference: data.assetPreference as any,
      preferredRegions: data.preferredRegions,
      preferredSectors: data.preferredSectors,
      avoidedSectors: data.avoidedSectors,
      notes: data.notes,
      strategyMessage: data.strategyMessage,
    });
    return toProfileView(profile);
  },

  // ─────────────────────────────────────────────────────────────────────────
  // Report generation
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Create a report record and mark it generating. Returns immediately so the
   * HTTP handler can respond before the (slow) LLM call on serverless hosts.
   */
  async startReportGeneration(params: {
    userId: string;
    portfolioId: string;
  }): Promise<{ reportId: string; status: "GENERATING" }> {
    const { userId, portfolioId } = params;

    const portfolio = await portfolioRepository.findById(portfolioId);
    if (!portfolio) {
      throw new NotFoundError("Portfolio not found.");
    }
    if (portfolio.userId !== userId) {
      throw new NotFoundError("Portfolio not found.");
    }

    const pendingReport = await aiReportRepository.createPending({
      userId,
      portfolioId,
    });
    await aiReportRepository.markGenerating(pendingReport.id);

    const user = await userRepository.findById(userId);
    void auditService.log({
      userId,
      email: user?.email,
      action: "analysis.start",
      resource: "ai_report",
      resourceId: pendingReport.id,
      summary: `Started AI analysis for portfolio ${portfolioId}`,
      meta: { portfolioId },
    });

    return { reportId: pendingReport.id, status: "GENERATING" };
  },

  /**
   * Run the full analysis pipeline for an existing GENERATING report.
   * Safe to call from a background task (e.g. Vercel waitUntil).
   */
  async executeReportGeneration(params: {
    reportId: string;
    userId: string;
    portfolioId: string;
  }): Promise<ReportView> {
    const { reportId, userId, portfolioId } = params;

    try {
      const [
        portfolioView,
        investorProfile,
        newsContext,
        filingsContext,
        earningsContext,
        consensusContext,
      ] = await Promise.all([
          enrichmentService.getPortfolioView(portfolioId),
          investmentProfileRepository.findByUserId(userId),
          newsService.getNewsForPortfolio(portfolioId, {
            maxHoldings: 12,
            articlesPerTicker: 4,
            maxTotalArticles: 32,
            daysBack: 7,
          }),
          filingsService.getFilingsForPortfolio(portfolioId, {
            maxHoldings: 12,
            filingsPerTicker: 3,
            daysBack: 90,
          }),
          earningsService.getEarningsForPortfolio(portfolioId, { maxTickers: 14 }),
          getSuperinvestorConsensusContext(),
        ]);

      // Build input context with source warnings for data quality
      const portfolioContext = portfolioViewToContext(portfolioView);
      const sourceWarnings: string[] = [];

      // Check for unenriched holdings
      const unenrichedHoldings = portfolioContext.holdings.filter((h) => !h.isEnriched);
      if (unenrichedHoldings.length > 0) {
        sourceWarnings.push(
          `${unenrichedHoldings.length} holding(s) are missing market data: ${unenrichedHoldings.map((h) => h.symbol).join(", ")}`,
        );
      }

      // Check for stale data
      if (portfolioContext.lastEnrichedAt) {
        const hoursSinceEnrichment =
          (Date.now() - portfolioContext.lastEnrichedAt.getTime()) / (1000 * 60 * 60);
        if (hoursSinceEnrichment > 24) {
          sourceWarnings.push(
            `Market data is ${Math.floor(hoursSinceEnrichment)} hours old. Consider refreshing for current prices.`,
          );
        }
      }

      // Add news-related warnings
      if (newsContext.warnings.length > 0) {
        sourceWarnings.push(...newsContext.warnings);
      }
      if (newsContext.items.length === 0 && newsContext.tickersQueried.length > 0) {
        sourceWarnings.push(
          `No recent news found for key holdings (${newsContext.tickersQueried.join(", ")})`,
        );
      }

      // Add filings-related warnings
      if (filingsContext.tickersNotFound.length > 0) {
        sourceWarnings.push(
          `SEC filings not available for: ${filingsContext.tickersNotFound.join(", ")} (may be non-U.S. or ETF)`,
        );
      }
      if (filingsContext.warnings.length > 0) {
        // Only add unique warnings not already included
        for (const warning of filingsContext.warnings) {
          if (!sourceWarnings.includes(warning)) {
            sourceWarnings.push(warning);
          }
        }
      }

      // Convert news context to analysis input format
      const newsItems: NewsItem[] = newsContext.items.map((item) => ({
        ticker: item.ticker,
        headline: item.headline,
        summary: item.summary,
        source: item.source,
        publishedAt: item.publishedAt,
        sentiment: item.sentiment,
      }));

      // Convert filings context to analysis input format
      const filingItems: FilingItem[] = filingsContext.items.map((item) => ({
        ticker: item.ticker,
        filingType: item.filingType,
        summary: item.summary,
        filedAt: item.filedAt,
        source: item.source,
      }));

      // Convert earnings context to analysis input format
      const earningsItems: EarningsItem[] = earningsContext.items.map((e) => ({
        ticker: e.ticker,
        lastReportDate: e.lastReportDate,
        lastReportPeriod: e.lastReportPeriod,
        epsActual: e.epsActual,
        epsEstimate: e.epsEstimate,
        surprisePct: e.surprisePct,
        surpriseLabel: e.surpriseLabel,
        revenueActual: e.revenueActual,
        revenueEstimate: e.revenueEstimate,
        nextReportDate: e.nextReportDate,
        nextReportTiming: e.nextReportTiming,
        source: e.source,
      }));

      if (earningsContext.warnings.length > 0) {
        for (const w of earningsContext.warnings) {
          if (!sourceWarnings.includes(w)) sourceWarnings.push(w);
        }
      }

      // Superinvestor consensus — flag which crowded names the user already owns
      const heldSymbols = new Set(
        portfolioContext.holdings.map((h) => h.symbol.trim().toUpperCase()),
      );
      const superinvestorContext: SuperinvestorContext | undefined =
        consensusContext
          ? {
              asOfLabel: consensusContext.asOfLabel,
              liveFilerCount: consensusContext.liveFilerCount,
              minHolders: consensusContext.minHolders,
              longs: consensusContext.longs.map((c) => ({
                ...c,
                heldByUser: heldSymbols.has(c.ticker.toUpperCase()),
              })),
              shorts: consensusContext.shorts.map((c) => ({
                ...c,
                heldByUser: heldSymbols.has(c.ticker.toUpperCase()),
              })),
            }
          : undefined;

      if (!superinvestorContext) {
        sourceWarnings.push(
          "Superinvestor 13F consensus was unavailable for this run; crowd-positioning was not factored in.",
        );
      }

      console.info(
        `[analysis] Context: ${portfolioContext.holdingCount} holdings, ${newsItems.length} news, ${filingItems.length} filings, ${earningsItems.length} earnings, ${
          superinvestorContext
            ? `${superinvestorContext.longs.length} consensus longs`
            : "no superinvestor consensus"
        }`,
      );

      const input: AnalysisInput = {
        portfolio: portfolioContext,
        investorProfile: investorProfile
          ? dbProfileToContext(investorProfile)
          : null,
        newsContext: newsItems.length > 0 ? newsItems : undefined,
        filingsContext: filingItems.length > 0 ? filingItems : undefined,
        earningsContext: earningsItems.length > 0 ? earningsItems : undefined,
        superinvestorContext,
        sourceWarnings: sourceWarnings.length > 0 ? sourceWarnings : undefined,
      };

      // Generate report
      console.info("[analysis] Generating report with provider:", getGeneratorName());
      const generator = getReportGenerator();
      const analysis = await generator.generate(input);

      // Persist completed report
      const completedReport = await aiReportRepository.completeReport(
        reportId,
        {
          summary: analysis.summary,
          strengths: analysis.strengths,
          risks: analysis.risks,
          opportunities: analysis.opportunities,
          suggestedActions: analysis.suggestedActions,
          followUpQuestions: analysis.followUpQuestions,
          modelUsed: generator.name,
          rawJson: JSON.parse(JSON.stringify(analysis)),
        },
      );

      return toReportView(completedReport);
    } catch (err) {
      // Mark as failed with detailed error info
      let errorMessage: string;
      if (err instanceof AnalysisProviderError) {
        errorMessage = `[${err.code}] ${err.message}`;
        console.error("[analysis] Provider error:", err.code, err.message, err.details);
      } else if (err instanceof Error) {
        errorMessage = err.message;
        console.error("[analysis] Error:", err);
      } else {
        errorMessage = "Unknown error during analysis.";
        console.error("[analysis] Unknown error:", err);
      }

      await aiReportRepository.markFailed(reportId, errorMessage);

      // Re-throw with a user-friendly message
      if (err instanceof AnalysisProviderError) {
        switch (err.code) {
          case "INVALID_API_KEY":
            throw new AppError({
              message: "AI service configuration error. Please contact support.",
              status: 500,
              code: "AI_CONFIG_ERROR",
            });
          case "RATE_LIMITED":
            throw new AppError({
              message: "AI service is temporarily busy. Please try again in a few minutes.",
              status: 429,
              code: "RATE_LIMITED",
            });
          case "VALIDATION_ERROR":
            throw new AppError({
              message: "Analysis failed to produce valid results. Please try again.",
              status: 500,
              code: "AI_VALIDATION_ERROR",
            });
          default:
            throw new AppError({
              message: "Analysis failed. Please try again later.",
              status: 500,
              code: "AI_ERROR",
            });
        }
      }
      throw err;
    }
  },

  /**
   * Synchronous path used in local dev — start + execute in one call.
   */
  async generateReport(params: {
    userId: string;
    portfolioId: string;
  }): Promise<ReportView> {
    const { reportId } = await this.startReportGeneration(params);
    return this.executeReportGeneration({
      reportId,
      userId: params.userId,
      portfolioId: params.portfolioId,
    });
  },

  /**
   * Fetch a report by id, verifying it belongs to the user's portfolio.
   */
  async getReportForUser(params: {
    userId: string;
    portfolioId: string;
    reportId: string;
  }): Promise<ReportView | null> {
    const portfolio = await portfolioRepository.findById(params.portfolioId);
    if (!portfolio || portfolio.userId !== params.userId) {
      throw new NotFoundError("Portfolio not found.");
    }
    const report = await aiReportRepository.findById(params.reportId);
    if (!report || report.portfolioId !== params.portfolioId) {
      return null;
    }
    return toReportView(report);
  },

  // ─────────────────────────────────────────────────────────────────────────
  // Report retrieval
  // ─────────────────────────────────────────────────────────────────────────

  async getLatestReport(portfolioId: string): Promise<ReportView | null> {
    const report = await aiReportRepository.findLatestForPortfolio(portfolioId);
    return report ? toReportView(report) : null;
  },

  async getLatestReportForUser(userId: string): Promise<ReportView | null> {
    const report = await aiReportRepository.findLatestForUser(userId);
    return report ? toReportView(report) : null;
  },

  async getReportById(reportId: string): Promise<ReportView | null> {
    const report = await aiReportRepository.findById(reportId);
    return report ? toReportView(report) : null;
  },

  async listReportsForPortfolio(
    portfolioId: string,
  ): Promise<ReportView[]> {
    const reports = await aiReportRepository.listByPortfolio(portfolioId);
    return reports.map(toReportView);
  },

  // ─────────────────────────────────────────────────────────────────────────
  // Analysis readiness check
  // ─────────────────────────────────────────────────────────────────────────

  async checkAnalysisReadiness(params: {
    userId: string;
    portfolioId: string;
  }): Promise<{
    ready: boolean;
    hasProfile: boolean;
    hasPortfolio: boolean;
    isEnriched: boolean;
    holdingCount: number;
    message: string | null;
    provider: string;
    isRealProvider: boolean;
  }> {
    const { userId, portfolioId } = params;

    const [portfolio, profile] = await Promise.all([
      portfolioRepository.findById(portfolioId),
      investmentProfileRepository.findByUserId(userId),
    ]);

    const hasPortfolio = portfolio != null && portfolio.userId === userId;
    const hasProfile = profile != null;
    const isEnriched = hasPortfolio && portfolio.lastEnrichedAt != null;
    const holdingCount = hasPortfolio ? portfolio.holdings.length : 0;

    let message: string | null = null;
    let ready = true;

    if (!hasPortfolio) {
      ready = false;
      message = "Portfolio not found. Please import a portfolio first.";
    } else if (holdingCount === 0) {
      ready = false;
      message = "Portfolio has no holdings to analyze.";
    } else if (!isEnriched) {
      ready = false;
      message =
        "Portfolio has not been enriched with market data. Please refresh market data first.";
    }

    return {
      ready,
      hasProfile,
      hasPortfolio,
      isEnriched,
      holdingCount,
      message,
      provider: getGeneratorName(),
      isRealProvider: isRealGeneratorAvailable(),
    };
  },

  // ─────────────────────────────────────────────────────────────────────────
  // Provider information
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Get the name of the current analysis provider.
   */
  getProviderName(): string {
    return getGeneratorName();
  },

  /**
   * Check if a real (non-mock) analysis provider is available.
   */
  isRealProviderAvailable(): boolean {
    return isRealGeneratorAvailable();
  },
};
