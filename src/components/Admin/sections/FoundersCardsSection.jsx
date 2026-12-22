import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Crown, RefreshCw, Save, ShieldCheck, Upload } from "lucide-react";
import { C } from "../AdminUI.jsx";
import { foundersCardService, parseFoundersCardsCsv } from "../../../services/foundersCardService";
import { notifyAdminActionFailed, notifySavedSuccessfully } from "../../../contexts/ToastContext";

const TIER_ORDER = ["Silver", "Gold", "Diamond", "VIP"];

function SectionCard({ title, description, children }) {
  return (
    <section aria-label={title} style={{ padding: 18, background: C.bg2, border: `1px solid ${C.border}`, borderRadius: 14 }}>
      <h2 style={{ margin: 0, color: C.text, fontSize: 16 }}>{title}</h2>
      {description && <p style={{ margin: "5px 0 16px", color: C.muted, fontSize: 12, lineHeight: 1.5 }}>{description}</p>}
      {children}
    </section>
  );
}

function ToggleSwitch({ label, checked, disabled = false, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      style={{
        position: "relative",
        width: 44,
        height: 24,
        flex: "0 0 44px",
        padding: 2,
        border: `1px solid ${checked ? C.accent : C.border2}`,
        borderRadius: 20,
        background: checked ? `${C.accent}55` : C.bg3,
        opacity: disabled ? 0.55 : 1,
        cursor: disabled ? "not-allowed" : "pointer",
        transition: "background .18s, border-color .18s",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          top: 2,
          left: checked ? 22 : 2,
          width: 18,
          height: 18,
          borderRadius: "50%",
          background: checked ? C.accent : C.muted,
          transition: "left .18s, background .18s",
        }}
      />
    </button>
  );
}

const inputStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "9px 10px",
  color: C.text,
  background: C.bg,
  border: `1px solid ${C.border2}`,
  borderRadius: 8,
  font: "inherit",
};

function createDraft(tier) {
  return {
    list_price: String(tier.list_price ?? ""),
    price_currency: tier.price_currency || "",
    max_per_user: String(tier.max_per_user ?? 1),
    sale_enabled: Boolean(tier.sale_enabled),
    transfers_enabled: Boolean(tier.transfers_enabled),
  };
}

export function calculatePotentialRevenue(tiers, drafts = {}) {
  const revenueTiers = (Array.isArray(tiers) ? tiers : []).map((tier) => {
    const draft = drafts[tier.tier];
    const price = Number(draft ? draft.list_price : tier.list_price);
    const currency = draft ? draft.price_currency : tier.price_currency;
    const priceCents = Math.round(price * 100);
    const supply = Number(tier.supply);
    const available = Number(tier.available);
    const configured = currency === "USD" && Number.isFinite(priceCents) && priceCents > 0 && priceCents <= 1_000_000_000;
    const validSupply = Number.isFinite(supply) && supply > 0;
    const validAvailable = Number.isFinite(available) && available >= 0;
    const unitPrice = configured ? priceCents / 100 : 0;

    return {
      tier: tier.tier,
      configured,
      price: unitPrice,
      supply: validSupply ? supply : 0,
      available: validAvailable ? available : 0,
      fullSupplyPotential: configured && validSupply ? unitPrice * supply : 0,
      availablePotential: configured && validAvailable ? unitPrice * available : 0,
    };
  });

  return {
    tiers: revenueTiers,
    fullSupplyTotal: revenueTiers.reduce((total, tier) => total + tier.fullSupplyPotential, 0),
    availableTotal: revenueTiers.reduce((total, tier) => total + tier.availablePotential, 0),
    configuredTierCount: revenueTiers.filter((tier) => tier.configured).length,
  };
}

function formatUsd(amount) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export default function FoundersCardsSection() {
  const [config, setConfig] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [policyDraft, setPolicyDraft] = useState({ reservation_hours: "24", late_paystack_action: "auto_refund" });
  const [loading, setLoading] = useState(true);
  const [savingTier, setSavingTier] = useState(null);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const updateConfiguredTier = (tierName, update) => {
    setConfig((current) => current && ({
      ...current,
      tiers: current.tiers.map((tier) => (
        tier.tier === tierName ? { ...tier, ...update } : tier
      )),
    }));
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await foundersCardService.getAdminConfig();
      const nextDrafts = Object.fromEntries((result.tiers || []).map((tier) => [tier.tier, createDraft(tier)]));
      setConfig(result);
      setDrafts(nextDrafts);
      setPolicyDraft({
        reservation_hours: String(result.policy?.reservation_hours ?? 24),
        late_paystack_action: result.policy?.late_paystack_action || "auto_refund",
      });
    } catch (loadError) {
      setError(loadError.message || "Could not load founders-card controls.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const updateDraft = (tier, key, value) => {
    setDrafts((current) => ({
      ...current,
      [tier]: { ...current[tier], [key]: value },
    }));
  };

  const saveTier = async (event, tier) => {
    event.preventDefault();
    const configuredTier = config?.tiers?.find((item) => item.tier === tier);
    if (!configuredTier) return;
    const nextTier = {
      ...configuredTier,
      list_price: Number(drafts[tier].list_price),
      price_currency: drafts[tier].price_currency || null,
      max_per_user: Number(drafts[tier].max_per_user),
      sale_enabled: Boolean(drafts[tier].sale_enabled),
      transfers_enabled: Boolean(drafts[tier].transfers_enabled),
    };
    updateConfiguredTier(tier, nextTier);
    setSavingTier(tier);
    setError("");
    setSuccess("");
    try {
      await foundersCardService.updateTier(tier, drafts[tier]);
      setSuccess(`${tier} settings saved.`);
      notifySavedSuccessfully(`${tier} Founders Card settings are up to date.`);
    } catch (saveError) {
      updateConfiguredTier(tier, configuredTier);
      notifyAdminActionFailed(saveError, `Could not save ${tier} Founders Card settings`);
      setError(saveError.message || `Could not save ${tier} settings.`);
    } finally {
      setSavingTier(null);
    }
  };

  const toggleTierSales = async (tierName, enabled) => {
    if (savingTier !== null) return;
    const configuredTier = config?.tiers?.find((item) => item.tier === tierName);
    if (!configuredTier) return;
    if (enabled && (!registryReady || configuredTier.price_currency !== "USD")) {
      const message = "Import the complete registry and save a confirmed USD price before enabling sales.";
      notifyAdminActionFailed(message, "Could not enable card sales");
      setError(message);
      return;
    }

    const previousEnabled = Boolean(configuredTier.sale_enabled);
    setSavingTier(tierName);
    setError("");
    setSuccess("");
    updateConfiguredTier(tierName, { sale_enabled: enabled });
    setDrafts((current) => ({
      ...current,
      [tierName]: { ...current[tierName], sale_enabled: enabled },
    }));

    try {
      await foundersCardService.updateTier(tierName, {
        ...createDraft(configuredTier),
        sale_enabled: enabled,
      });
      setSuccess(`${tierName} sales ${enabled ? "enabled" : "paused"}.`);
      notifySavedSuccessfully(`${tierName} card sales are ${enabled ? "enabled" : "paused"}.`);
    } catch (saveError) {
      updateConfiguredTier(tierName, { sale_enabled: previousEnabled });
      notifyAdminActionFailed(saveError, `Could not update ${tierName} card sales`);
      setDrafts((current) => ({
        ...current,
        [tierName]: { ...current[tierName], sale_enabled: previousEnabled },
      }));
      setError(saveError.message || `Could not ${enabled ? "enable" : "pause"} ${tierName} sales.`);
    } finally {
      setSavingTier(null);
    }
  };

  const savePolicy = async (event) => {
    event.preventDefault();
    setSavingPolicy(true);
    setError("");
    setSuccess("");
    try {
      await foundersCardService.updatePolicy(policyDraft);
      setSuccess("Reservation and late-payment policy saved. It applies to new reservations and payment attempts; existing reservations keep their current expiry.");
      notifySavedSuccessfully("The reservation and late-payment policy is saved.");
      await load();
    } catch (saveError) {
      notifyAdminActionFailed(saveError, "Could not save the reservation policy");
      setError(saveError.message || "Could not save the founders-card policy.");
    } finally {
      setSavingPolicy(false);
    }
  };

  const importRegistry = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setImporting(true);
    setError("");
    setSuccess("");
    try {
      const cards = parseFoundersCardsCsv(await file.text());
      const count = await foundersCardService.importRegistry(cards);
      setSuccess(`Imported ${Number(count).toLocaleString()} cards from the supplied registry.`);
      notifySavedSuccessfully(`${Number(count).toLocaleString()} Founders Card serials were registered.`);
      await load();
    } catch (importError) {
      notifyAdminActionFailed(importError, "Could not import the Founders Card registry");
      setError(importError.message || "Could not import the founders-card registry.");
    } finally {
      setImporting(false);
    }
  };

  if (loading && !config) {
    return <div style={{ color: C.muted, padding: 24 }}>Loading founders-card controls…</div>;
  }

  const registryCount = Number(config?.registry_count || 0);
  const registryReady = registryCount === 1400;
  const latePayments = Array.isArray(config?.late_payments) ? config.late_payments : [];
  const potentialRevenue = calculatePotentialRevenue(config?.tiers, drafts);
  const maximumTierPotential = Math.max(1, ...potentialRevenue.tiers.map((tier) => tier.fullSupplyPotential));
  const fieldLabel = { display: "grid", gap: 6, color: C.text2, fontSize: 12, fontWeight: 700 };
  const buttonStyle = (primary = false) => ({
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    minHeight: 36,
    padding: "8px 12px",
    color: primary ? "#111" : C.text2,
    background: primary ? C.accent : C.bg3,
    border: `1px solid ${primary ? C.accent : C.border2}`,
    borderRadius: 8,
    font: "inherit",
    fontSize: 12,
    fontWeight: 800,
    cursor: importing || savingTier || savingPolicy ? "wait" : "pointer",
  });

  return (
    <div style={{ display: "grid", gap: 16, maxWidth: 1120 }}>
      <header style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ display: "grid", placeItems: "center", width: 42, height: 42, borderRadius: 12, background: `${C.accent}12`, border: `1px solid ${C.accent}28` }}>
          <Crown size={20} color={C.accent} />
        </div>
        <div style={{ flex: 1 }}>
          <h1 style={{ margin: 0, fontSize: 22, color: C.text }}>Founders Cards</h1>
          <p style={{ margin: "4px 0 0", color: C.muted, fontSize: 12 }}>Registry, sales limits, pricing, and internal transfer controls.</p>
        </div>
        <button type="button" onClick={load} disabled={loading} style={buttonStyle()} aria-label="Refresh founders-card controls">
          <RefreshCw size={14} />Refresh
        </button>
      </header>

      {error && <div role="alert" style={{ padding: 12, color: "#fca5a5", background: "#ef444414", border: "1px solid #ef444433", borderRadius: 9 }}>{error}</div>}
      {success && <div role="status" style={{ padding: 12, color: C.accent, background: `${C.accent}0c`, border: `1px solid ${C.accent}22`, borderRadius: 9 }}>{success}</div>}

      <SectionCard
        title="Fixed serial registry"
        description="Import the supplied founders_cards.csv exactly once. Serial numbers and codes are the permanent collection identity; do not regenerate or replace this registry after issuing cards."
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, padding: 14, background: C.bg, border: `1px solid ${C.border2}`, borderRadius: 10 }}>
          <div>
            <div style={{ color: C.text, fontSize: 14, fontWeight: 800 }}>{registryCount.toLocaleString()} / 1,400 cards registered</div>
            <div style={{ marginTop: 4, color: registryReady ? C.accent : C.warn, fontSize: 12 }}>
              {registryReady ? "Registry imported and locked." : "Sales remain unavailable until the complete registry is imported."}
            </div>
          </div>
          <label style={{ ...buttonStyle(true), cursor: importing ? "wait" : "pointer" }}>
            <Upload size={14} />{importing ? "Importing…" : registryReady ? "Registry locked" : "Import CSV registry"}
            <input
              type="file"
              accept=".csv,text/csv"
              aria-label="Import founders-card CSV registry"
              disabled={importing || registryReady}
              onChange={importRegistry}
              style={{ display: "none" }}
            />
          </label>
        </div>
        {!registryReady && (
          <div style={{ display: "flex", gap: 8, marginTop: 12, color: C.warn, fontSize: 12, lineHeight: 1.5 }}>
            <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
            The registry includes private one-time card codes. Only an active CEO can import it, and the codes are never included in the public catalog.
          </div>
        )}
      </SectionCard>

      {latePayments.length > 0 && (
        <SectionCard
          title={`Late-payment follow-up · ${latePayments.length}`}
          description="Expired Paystack charges trigger a refund request automatically; refund-pending entries must be checked in Paystack, and refund-required entries need manual follow-up. Late crypto transactions awaiting verification are listed here; confirmed late crypto payments require a manual refund. No card is issued after its serial has been released."
        >
          <div style={{ display: "grid", gap: 8 }}>
            {latePayments.map((payment) => (
              <div key={payment.order_id} style={{ display: "grid", gap: 5, padding: 12, background: C.bg, border: `1px solid ${C.border2}`, borderRadius: 9 }}>
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8, color: C.text, fontSize: 12, fontWeight: 800 }}>
                  <span>{payment.tier} · {payment.provider} · {payment.status.replace(/_/g, " ")}</span>
                  <span>{new Intl.NumberFormat("en-US", { style: "currency", currency: payment.currency, minimumFractionDigits: 2 }).format(Number(payment.amount_minor) / 100)}</span>
                </div>
                <div style={{ color: C.muted, fontSize: 11, overflowWrap: "anywhere" }}>Order: {payment.order_id} · User: {payment.user_id}</div>
                <div style={{ color: C.muted, fontSize: 11, overflowWrap: "anywhere" }}>Provider reference: {payment.provider_reference}</div>
                {payment.failure_reason && <div style={{ color: C.warn, fontSize: 11, lineHeight: 1.5 }}>{payment.failure_reason}</div>}
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      <SectionCard
        title="Reservation and late-payment policy"
        description="These settings apply collection-wide. Changing them does not alter expiry times on orders that already exist. Crypto refunds always require manual handling because Xeevia does not control users' sending wallets."
      >
        <form onSubmit={savePolicy} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", alignItems: "end", gap: 12 }}>
          <label style={fieldLabel}>Reservation duration (hours)
            <input
              style={inputStyle}
              type="number"
              min="1"
              max="168"
              step="1"
              required
              value={policyDraft.reservation_hours}
              onChange={(event) => setPolicyDraft((current) => ({ ...current, reservation_hours: event.target.value }))}
            />
          </label>
          <label style={fieldLabel}>Late Paystack payment
            <select
              style={inputStyle}
              value={policyDraft.late_paystack_action}
              onChange={(event) => setPolicyDraft((current) => ({ ...current, late_paystack_action: event.target.value }))}
            >
              <option value="auto_refund">Automatically request a refund</option>
              <option value="manual_review">Flag for manual refund review</option>
            </select>
          </label>
          <button type="submit" disabled={savingPolicy || savingTier !== null} style={buttonStyle(true)}>
            <Save size={13} />{savingPolicy ? "Saving policy…" : "Save policy"}
          </button>
        </form>
      </SectionCard>

      <SectionCard
        title="Revenue potential (USD)"
        description="Estimates use the selected prices, including unsaved edits. Full-supply potential assumes every fixed-supply card sells once at list price; available-inventory potential uses only currently available cards. These are gross estimates, not collected revenue, and include only tiers with a confirmed USD price."
      >
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 10, marginBottom: 14 }}>
          <div style={{ padding: 14, border: `1px solid ${C.accent}25`, borderRadius: 10, background: `${C.accent}08` }}>
            <div style={{ color: C.muted, fontSize: 11, fontWeight: 700 }}>Full-supply potential</div>
            <strong aria-label="Full-supply potential total" style={{ display: "block", marginTop: 6, color: C.accent, fontSize: 22 }}>{formatUsd(potentialRevenue.fullSupplyTotal)}</strong>
            <div style={{ marginTop: 4, color: C.muted, fontSize: 10 }}>All configured tiers · {potentialRevenue.configuredTierCount} of {potentialRevenue.tiers.length} priced</div>
          </div>
          <div style={{ padding: 14, border: `1px solid ${C.info}25`, borderRadius: 10, background: `${C.info}08` }}>
            <div style={{ color: C.muted, fontSize: 11, fontWeight: 700 }}>Available-inventory potential</div>
            <strong aria-label="Available-inventory potential total" style={{ display: "block", marginTop: 6, color: C.info, fontSize: 22 }}>{formatUsd(potentialRevenue.availableTotal)}</strong>
            <div style={{ marginTop: 4, color: C.muted, fontSize: 10 }}>Currently available cards only</div>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
          {potentialRevenue.tiers.map((tier) => {
            const tierConfig = config?.tiers?.find((item) => item.tier === tier.tier);
            const salesEnabled = Boolean(drafts[tier.tier]?.sale_enabled);
            return (
              <article key={tier.tier} aria-label={`${tier.tier} revenue estimate`} style={{ minWidth: 0, padding: 13, border: `1px solid ${C.border2}`, borderRadius: 10, background: C.bg }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                  <strong style={{ color: C.text, fontSize: 13 }}>{tier.tier}</strong>
                  <span style={{ color: salesEnabled ? C.accent : C.muted, fontSize: 10, fontWeight: 750 }}>{salesEnabled ? "Sales on" : "Sales off"}</span>
                </div>
                {tier.configured ? (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 10, color: C.muted, fontSize: 10 }}>
                      <span>Full supply · {tier.supply.toLocaleString()} cards</span>
                      <strong style={{ color: C.text2 }}>{formatUsd(tier.fullSupplyPotential)}</strong>
                    </div>
                    <div role="meter" aria-label={`${tier.tier} full-supply potential`} aria-valuemin={0} aria-valuemax={maximumTierPotential} aria-valuenow={tier.fullSupplyPotential} style={{ height: 6, marginTop: 6, overflow: "hidden", borderRadius: 8, background: `${C.accent}18` }}>
                      <div style={{ width: `${(tier.fullSupplyPotential / maximumTierPotential) * 100}%`, height: "100%", borderRadius: "inherit", background: C.accent }} />
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 9, color: C.muted, fontSize: 10 }}>
                      <span>Available · {tier.available.toLocaleString()} cards</span>
                      <strong style={{ color: C.info }}>{formatUsd(tier.availablePotential)}</strong>
                    </div>
                  </>
                ) : (
                  <p style={{ margin: "10px 0 0", color: C.warn, fontSize: 11 }}>Confirm a USD price to include this tier.</p>
                )}
                {tierConfig && <div style={{ marginTop: 7, color: C.muted, fontSize: 10 }}>Price: {tier.configured ? formatUsd(tier.price) : "not confirmed"}</div>}
              </article>
            );
          })}
        </div>
      </SectionCard>

      <SectionCard
        title="Tier controls"
        description="Prices use USD as the settlement base: Paystack converts to NGN at checkout, while crypto payments use verified USD stablecoins. The CSV prices have no currency, so sales start off until you explicitly confirm each tier's denomination."
      >
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: 12 }}>
          {TIER_ORDER.map((tierName) => {
            const tier = (config?.tiers || []).find((item) => item.tier === tierName);
            const draft = drafts[tierName];
            if (!tier || !draft) return null;
            const canEnableSales = registryReady && tier.price_currency === "USD";
            return (
              <form key={tierName} onSubmit={(event) => saveTier(event, tierName)} style={{ display: "grid", gap: 10, padding: 14, background: C.bg, border: `1px solid ${C.border2}`, borderRadius: 10 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                  <strong style={{ color: C.text, fontSize: 14 }}>{tierName}</strong>
                  <span style={{ color: C.muted, fontSize: 11 }}>{tier.owned} owned · {tier.available} available · {tier.reserved} reserved</span>
                </div>
                <div style={{ color: C.muted, fontSize: 11 }}>Fixed supply: {tier.supply.toLocaleString()}</div>
                <label style={fieldLabel}>Price (USD)
                  <input style={inputStyle} type="number" min="0.01" max="10000000" step="0.01" required disabled={savingTier !== null} value={draft.list_price} onChange={(event) => updateDraft(tierName, "list_price", event.target.value)} />
                </label>
                <label style={fieldLabel}>Confirm price currency
                  <select style={inputStyle} disabled={savingTier !== null} value={draft.price_currency} onChange={(event) => updateDraft(tierName, "price_currency", event.target.value)}>
                    <option value="">Not confirmed</option>
                    <option value="USD">USD</option>
                  </select>
                </label>
                <label style={fieldLabel}>Maximum cards per user
                  <input style={inputStyle} type="number" min="1" max="50" step="1" required disabled={savingTier !== null} value={draft.max_per_user} onChange={(event) => updateDraft(tierName, "max_per_user", event.target.value)} />
                </label>
                <div style={{ display: "grid", gap: 9, padding: 10, border: `1px solid ${C.border2}`, borderRadius: 9, background: C.bg2 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                    <div style={{ display: "grid", gap: 3 }}>
                      <span style={{ color: C.text2, fontSize: 12, fontWeight: 750 }}>Card sales</span>
                      <span style={{ color: draft.sale_enabled ? C.accent : C.muted, fontSize: 11, fontWeight: 800 }}>{draft.sale_enabled ? "ON · Sales enabled" : "OFF · Sales paused"}</span>
                    </div>
                    <ToggleSwitch
                      label={`Enable ${tierName} sales`}
                      checked={draft.sale_enabled}
                      disabled={savingTier !== null || (!canEnableSales && !draft.sale_enabled)}
                      onChange={(enabled) => toggleTierSales(tierName, enabled)}
                    />
                  </div>
                  {!canEnableSales && !draft.sale_enabled && (
                    <span style={{ color: C.warn, fontSize: 10, lineHeight: 1.4 }}>
                      Enable requires the complete registry and a saved USD price.
                    </span>
                  )}
                  <div style={{ height: 1, background: C.border }} />
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                    <div style={{ display: "grid", gap: 3 }}>
                      <span style={{ color: C.text2, fontSize: 12, fontWeight: 750 }}>Internal transfers</span>
                      <span style={{ color: draft.transfers_enabled ? C.accent : C.muted, fontSize: 11, fontWeight: 800 }}>{draft.transfers_enabled ? "ON · Transfers allowed" : "OFF · Transfers blocked"}</span>
                    </div>
                    <ToggleSwitch
                      label={`Allow ${tierName} internal transfers`}
                      checked={draft.transfers_enabled}
                      disabled={savingTier !== null}
                      onChange={(enabled) => updateDraft(tierName, "transfers_enabled", enabled)}
                    />
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6, color: C.muted, fontSize: 11 }}>
                  <ShieldCheck size={13} />Transfers change Xeevia ownership only, not blockchain ownership.
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 2 }}>
                  <button type="submit" disabled={savingTier !== null || savingPolicy} style={buttonStyle(true)}>
                    <Save size={13} />{savingTier === tierName ? "Saving…" : "Save tier settings"}
                  </button>
                </div>
              </form>
            );
          })}
        </div>
      </SectionCard>
    </div>
  );
}
