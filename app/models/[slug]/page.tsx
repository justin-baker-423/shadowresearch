import { notFound } from "next/navigation"
import { getModel } from "@/lib/models"
import { getMetaModel, META_MODELS } from "@/lib/meta-models"
import { getTeslaModel, TESLA_MODELS } from "@/lib/tesla-models"
import { getLemonadeModel, LEMONADE_MODELS } from "@/lib/lemonade-models"
import { getDeereModel, DEERE_MODELS } from "@/lib/deere-models"
import { getCelsiusModel, CELSIUS_MODELS } from "@/lib/celsius-models"
import { getAtlassianModel, ATLASSIAN_MODELS } from "@/lib/atlassian-models"
import { getSnowflakeModel, SNOWFLAKE_MODELS } from "@/lib/snowflake-models"
import { getNikeModel, NIKE_MODELS } from "@/lib/nike-models"
import { getTsmModel, TSM_MODELS } from "@/lib/tsm-models"
import { getQxoModel, QXO_MODELS } from "@/lib/qxo-models"
import { getHDModel, HD_MODELS } from "@/lib/hd-models"
import { getFicoModel, FICO_MODELS } from "@/lib/fico-models"
import { getLvmhModel, LVMH_MODELS } from "@/lib/lvmh-models"
import { getNetflixModel, NETFLIX_MODELS } from "@/lib/netflix-models"
import { getHersheyModel, HERSHEY_MODELS } from "@/lib/hershey-models"
import { getCostcoModel, COSTCO_MODELS } from "@/lib/costco-models"
import { getAnthropicModel, ANTHROPIC_MODELS } from "@/lib/anthropic-models"
import { getAmazonModel, AMAZON_MODELS } from "@/lib/amazon-models"
import { getBerkshireModel, BERKSHIRE_MODELS } from "@/lib/berkshire-models"
import { getNvrModel, NVR_MODELS } from "@/lib/nvr-models"
import ModelShell from "@/components/ModelShell"
import MetaModelShell from "@/components/MetaModelShell"
import TeslaModelShell from "@/components/TeslaModelShell"
import LemonadeModelShell from "@/components/LemonadeModelShell"
import DeereModelShell from "@/components/DeereModelShell"
import CelsiusModelShell from "@/components/CelsiusModelShell"
import AtlassianModelShell from "@/components/AtlassianModelShell"
import SnowflakeModelShell from "@/components/SnowflakeModelShell"
import NikeModelShell from "@/components/NikeModelShell"
import TsmModelShell from "@/components/TsmModelShell"
import QxoModelShell from "@/components/QxoModelShell"
import HDModelShell from "@/components/HDModelShell"
import FicoModelShell from "@/components/FicoModelShell"
import LvmhModelShell from "@/components/LvmhModelShell"
import NetflixModelShell from "@/components/NetflixModelShell"
import HersheyModelShell from "@/components/HersheyModelShell"
import CostcoModelShell from "@/components/CostcoModelShell"
import AnthropicModelShell from "@/components/AnthropicModelShell"
import AmazonModelShell from "@/components/AmazonModelShell"
import BerkshireModelShell from "@/components/BerkshireModelShell"
import NvrModelShell from "@/components/NvrModelShell"

export const revalidate = 300 // refresh prices every 5 minutes

interface Props {
  params: Promise<{ slug: string }>
}

async function yahooPrice(ticker: string): Promise<number | null> {
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=1d`,
      {
        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
        next: { revalidate: 300 },
      }
    )
    if (!res.ok) return null
    const json = await res.json()
    const price = json?.chart?.result?.[0]?.meta?.regularMarketPrice
    return typeof price === "number" ? price : null
  } catch {
    return null
  }
}

export async function generateStaticParams() {
  const { MODELS } = await import("@/lib/models")
  return [
    ...MODELS.map(m => ({ slug: m.slug })),
    ...META_MODELS.map(m => ({ slug: m.slug })),
    ...TESLA_MODELS.map(m => ({ slug: m.slug })),
    ...LEMONADE_MODELS.map(m => ({ slug: m.slug })),
    ...DEERE_MODELS.map(m => ({ slug: m.slug })),
    ...CELSIUS_MODELS.map(m => ({ slug: m.slug })),
    ...ATLASSIAN_MODELS.map(m => ({ slug: m.slug })),
    ...SNOWFLAKE_MODELS.map(m => ({ slug: m.slug })),
    ...NIKE_MODELS.map(m => ({ slug: m.slug })),
    ...TSM_MODELS.map(m => ({ slug: m.slug })),
    ...QXO_MODELS.map(m => ({ slug: m.slug })),
    ...HD_MODELS.map(m => ({ slug: m.slug })),
    ...FICO_MODELS.map(m => ({ slug: m.slug })),
    ...LVMH_MODELS.map(m => ({ slug: m.slug })),
    ...NETFLIX_MODELS.map(m => ({ slug: m.slug })),
    ...HERSHEY_MODELS.map(m => ({ slug: m.slug })),
    ...COSTCO_MODELS.map(m => ({ slug: m.slug })),
    ...ANTHROPIC_MODELS.map(m => ({ slug: m.slug })),
    ...AMAZON_MODELS.map(m => ({ slug: m.slug })),
    ...BERKSHIRE_MODELS.map(m => ({ slug: m.slug })),
    ...NVR_MODELS.map(m => ({ slug: m.slug })),
  ]
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  const model  = getModel(slug) ?? getMetaModel(slug) ?? getTeslaModel(slug) ?? getLemonadeModel(slug) ?? getDeereModel(slug) ?? getCelsiusModel(slug) ?? getAtlassianModel(slug) ?? getSnowflakeModel(slug) ?? getNikeModel(slug) ?? getTsmModel(slug) ?? getQxoModel(slug) ?? getHDModel(slug) ?? getFicoModel(slug) ?? getLvmhModel(slug) ?? getNetflixModel(slug) ?? getHersheyModel(slug) ?? getCostcoModel(slug) ?? getAnthropicModel(slug) ?? getAmazonModel(slug) ?? getBerkshireModel(slug) ?? getNvrModel(slug)
  if (!model) return {}
  return {
    title: `${model.ticker} DCF — ${model.name}`,
    description: model.description,
  }
}

export default async function ModelPage({ params }: Props) {
  const { slug } = await params

  // ── Tesla multi-segment models ────────────────────────────────
  const teslaModel = getTeslaModel(slug)
  if (teslaModel) {
    const livePrice = await yahooPrice(teslaModel.ticker)
    const adjusted  = livePrice ? { ...teslaModel, currentPrice: livePrice } : teslaModel
    const priceSource = livePrice ? "Live · NASDAQ" : "Hardcoded"
    return <TeslaModelShell model={adjusted} priceSource={priceSource} />
  }

  // ── Deere Ag Cycle + Mix-Shift models ────────────────────────
  const deereModel = getDeereModel(slug)
  if (deereModel) {
    const livePrice = await yahooPrice(deereModel.ticker)
    const adjusted  = livePrice ? { ...deereModel, currentPrice: livePrice } : deereModel
    const priceSource = livePrice ? "Live · NYSE" : "Hardcoded"
    return <DeereModelShell model={adjusted} priceSource={priceSource} />
  }

  // ── Lemonade IFP-driven models ────────────────────────────────
  const lemonadeModel = getLemonadeModel(slug)
  if (lemonadeModel) {
    const livePrice = await yahooPrice(lemonadeModel.ticker)
    const adjusted  = livePrice ? { ...lemonadeModel, currentPrice: livePrice } : lemonadeModel
    const priceSource = livePrice ? "Live · NYSE" : "Hardcoded"
    return <LemonadeModelShell model={adjusted} priceSource={priceSource} />
  }

  // ── Capex-Adjusted NOPAT models (Meta engine) ─────────────────
  const metaModel = getMetaModel(slug)
  if (metaModel) {
    const livePrice = await yahooPrice(metaModel.ticker)
    const adjusted  = livePrice ? { ...metaModel, currentPrice: livePrice } : metaModel
    const priceSource = livePrice ? "Live · NASDAQ" : "Hardcoded"
    return <MetaModelShell model={adjusted} priceSource={priceSource} />
  }

  // ── Celsius Holdings (standard engine, custom shell) ──────────
  const celsiusModel = getCelsiusModel(slug)
  if (celsiusModel) {
    const livePrice = await yahooPrice(celsiusModel.ticker)
    const adjusted  = livePrice ? { ...celsiusModel, currentPrice: livePrice } : celsiusModel
    const priceSource = livePrice ? "Live · NASDAQ" : "Hardcoded"
    return <CelsiusModelShell model={adjusted} priceSource={priceSource} />
  }

  // ── Atlassian R&D Capitalisation models ──────────────────────
  const atlassianModel = getAtlassianModel(slug)
  if (atlassianModel) {
    const livePrice = await yahooPrice(atlassianModel.ticker)
    const adjusted  = livePrice ? { ...atlassianModel, currentPrice: livePrice } : atlassianModel
    const priceSource = livePrice ? "Live · NASDAQ" : "Hardcoded"
    return <AtlassianModelShell model={adjusted} priceSource={priceSource} />
  }

  // ── Snowflake Consumption-model FCF DCF ───────────────────────
  const snowflakeModel = getSnowflakeModel(slug)
  if (snowflakeModel) {
    const livePrice = await yahooPrice(snowflakeModel.ticker)
    const adjusted  = livePrice ? { ...snowflakeModel, currentPrice: livePrice } : snowflakeModel
    const priceSource = livePrice ? "Live · NYSE" : "Hardcoded"
    return <SnowflakeModelShell model={adjusted} priceSource={priceSource} />
  }

  // ── Nike Two-Segment DCF ──────────────────────────────────────
  const nikeModel = getNikeModel(slug)
  if (nikeModel) {
    const livePrice = await yahooPrice(nikeModel.ticker)
    const adjusted  = livePrice ? { ...nikeModel, currentPrice: livePrice } : nikeModel
    const priceSource = livePrice ? "Live · NYSE" : "Hardcoded"
    return <NikeModelShell model={adjusted} priceSource={priceSource} />
  }

  // ── TSMC Pure-Play Foundry DCF ────────────────────────────────
  const tsmModel = getTsmModel(slug)
  if (tsmModel) {
    const livePrice = await yahooPrice(tsmModel.ticker)
    const adjusted  = livePrice ? { ...tsmModel, currentPrice: livePrice } : tsmModel
    const priceSource = livePrice ? "Live · NYSE" : "Hardcoded"
    return <TsmModelShell model={adjusted} priceSource={priceSource} />
  }

  // ── QXO NOPAT-based UFCF model ───────────────────────────────
  const qxoModel = getQxoModel(slug)
  if (qxoModel) {
    const livePrice = await yahooPrice(qxoModel.ticker)
    const adjusted  = livePrice ? { ...qxoModel, currentPrice: livePrice } : qxoModel
    const priceSource = livePrice ? "Live · NYSE" : "Hardcoded"
    return <QxoModelShell model={adjusted} priceSource={priceSource} />
  }

  // ── Home Depot UFCF two-slider model ─────────────────────────
  const hdModel = getHDModel(slug)
  if (hdModel) {
    const livePrice = await yahooPrice(hdModel.ticker)
    const adjusted  = livePrice ? { ...hdModel, currentPrice: livePrice } : hdModel
    const priceSource = livePrice ? "Live · NYSE" : "Hardcoded"
    return <HDModelShell model={adjusted} priceSource={priceSource} />
  }

  // ── FICO Pure FCF Compounder ──────────────────────────────────
  const ficoModel = getFicoModel(slug)
  if (ficoModel) {
    const livePrice = await yahooPrice(ficoModel.ticker)
    const adjusted  = livePrice ? { ...ficoModel, currentPrice: livePrice } : ficoModel
    const priceSource = livePrice ? "Live · NYSE" : "Hardcoded"
    return <FicoModelShell model={adjusted} priceSource={priceSource} />
  }

  // ── LVMH book-anchored DCF (ADR, EUR→USD÷5) ───────────────────
  const lvmhModel = getLvmhModel(slug)
  if (lvmhModel) {
    const [livePrice, eurUsd] = await Promise.all([
      yahooPrice(lvmhModel.ticker),
      yahooPrice("EURUSD=X"),
    ])
    const fx = eurUsd ?? 1.08
    const adjusted = livePrice ? { ...lvmhModel, currentPrice: livePrice } : lvmhModel
    const priceSource = livePrice ? "Live · OTC" : "Hardcoded"
    return <LvmhModelShell model={adjusted} priceSource={priceSource} fx={fx} />
  }

  // ── Netflix content-amortization DCF ──────────────────────────
  const netflixModel = getNetflixModel(slug)
  if (netflixModel) {
    const livePrice = await yahooPrice(netflixModel.ticker)
    const adjusted  = livePrice ? { ...netflixModel, currentPrice: livePrice } : netflixModel
    const priceSource = livePrice ? "Live · NASDAQ" : "Hardcoded"
    return <NetflixModelShell model={adjusted} priceSource={priceSource} />
  }

  // ── Hershey simple three-driver earnings DCF ─────────────────
  const hersheyModel = getHersheyModel(slug)
  if (hersheyModel) {
    const livePrice = await yahooPrice(hersheyModel.ticker)
    const adjusted  = livePrice ? { ...hersheyModel, currentPrice: livePrice } : hersheyModel
    const priceSource = livePrice ? "Live · NYSE" : "Hardcoded"
    return <HersheyModelShell model={adjusted} priceSource={priceSource} />
  }

  // ── Costco simple three-driver FCF DCF ────────────────────────
  const costcoModel = getCostcoModel(slug)
  if (costcoModel) {
    const livePrice = await yahooPrice(costcoModel.ticker)
    const adjusted  = livePrice ? { ...costcoModel, currentPrice: livePrice } : costcoModel
    const priceSource = livePrice ? "Live · NASDAQ" : "Hardcoded"
    return <CostcoModelShell model={adjusted} priceSource={priceSource} />
  }

  // ── Anthropic compute-driven underlying-economics DCF ─────────
  const anthropicModel = getAnthropicModel(slug)
  if (anthropicModel) {
    const livePrice = await yahooPrice(anthropicModel.ticker)
    const adjusted  = livePrice ? { ...anthropicModel, currentPrice: livePrice } : anthropicModel
    const priceSource = livePrice ? "Live · NASDAQ" : "Hardcoded"
    return <AnthropicModelShell model={adjusted} priceSource={priceSource} />
  }

  // ── Amazon sum-of-the-parts (AWS + ads + commerce + ANT stake) ─
  const amazonModel = getAmazonModel(slug)
  if (amazonModel) {
    const [livePrice, antPrice] = await Promise.all([
      yahooPrice(amazonModel.ticker),
      yahooPrice("ANT"),
    ])
    const adjusted = {
      ...amazonModel,
      currentPrice: livePrice ?? amazonModel.currentPrice,
      anthropic: { ...amazonModel.anthropic, antPrice: antPrice ?? amazonModel.anthropic.antPrice },
    }
    const priceSource = livePrice ? "Live · NASDAQ" : "Hardcoded"
    return <AmazonModelShell model={adjusted} priceSource={priceSource} />
  }

  // ── Berkshire book-value compounding model ───────────────────
  const berkshireModel = getBerkshireModel(slug)
  if (berkshireModel) {
    const livePrice = await yahooPrice(berkshireModel.ticker)
    const adjusted  = livePrice ? { ...berkshireModel, currentPrice: livePrice } : berkshireModel
    const priceSource = livePrice ? "Live · NYSE" : "Hardcoded"
    return <BerkshireModelShell model={adjusted} priceSource={priceSource} />
  }

  // ── NVR gross-margin-driven DCF ───────────────────────────────
  const nvrModel = getNvrModel(slug)
  if (nvrModel) {
    const livePrice = await yahooPrice(nvrModel.ticker)
    const adjusted  = livePrice ? { ...nvrModel, currentPrice: livePrice } : nvrModel
    const priceSource = livePrice ? "Live · NYSE" : "Hardcoded"
    return <NvrModelShell model={adjusted} priceSource={priceSource} />
  }

  // ── Standard earnings-based models (SAP / Chipotle engine) ────
  const model = getModel(slug)
  if (!model) notFound()

  const livePrice = await yahooPrice(model.ticker)
  let adjustedModel = { ...model }
  let priceSource = "Hardcoded"

  if (model.currency === "EUR") {
    const eurUsd = await yahooPrice("EURUSD=X")
    const fx = eurUsd ?? 1.08
    adjustedModel = {
      ...model,
      currency:     "USD",
      currentPrice: livePrice ?? parseFloat((model.currentPrice * fx).toFixed(2)),
      baseRevenue:  parseFloat((model.baseRevenue * fx).toFixed(1)),
      netCash:      parseFloat((model.netCash * fx).toFixed(2)),
    }
    priceSource = livePrice ? "Live · NYSE" : `Estimated (EUR×${fx.toFixed(2)})`
  } else {
    if (livePrice) {
      adjustedModel = { ...model, currentPrice: livePrice }
    }
    priceSource = livePrice ? "Live · NYSE" : "Hardcoded"
  }

  return <ModelShell model={adjustedModel} priceSource={priceSource} />
}
