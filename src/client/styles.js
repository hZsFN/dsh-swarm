/**
 * Adaptive dark/light stylesheet for `dsh-swarm` using DSH `--dsw-*` tokens
 * with clean fallbacks and Antigravity Swarm UI visual craft.
 */

export const STYLE_OWNER_ID = 'dsh-swarm'

export const SWARM_CSS = `
.dsh-swarm-root {
  --sw-bg: var(--dsw-alias-bg-base, #ffffff);
  --sw-surface: var(--dsw-alias-bg-layer-1, #ffffff);
  --sw-surface-2: var(--dsw-alias-bg-layer-2, #f7f8fa);
  --sw-surface-3: var(--dsw-alias-bg-layer-3, #eef1f5);
  --sw-card: var(--dsw-alias-card-fill, #fafbfc);
  --sw-card-hover: var(--dsw-alias-card-fill-hover, #f2f4f7);
  --sw-border: var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1));
  --sw-border-subtle: var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.06));
  --sw-border-strong: var(--dsw-alias-border-l3, rgba(0, 0, 0, 0.14));
  --sw-ink: var(--dsw-alias-label-primary, #14161a);
  --sw-ink-2: var(--dsw-alias-label-secondary, #4b5563);
  --sw-ink-3: var(--dsw-alias-label-tertiary, #737b86);
  --sw-ink-cap: var(--dsw-alias-label-caption, #9ca3af);
  --sw-accent: var(--dsw-static-deepseek-500, #4176e6);
  --sw-accent-soft: color-mix(in srgb, var(--sw-accent) 12%, transparent);
  --sw-accent-border: color-mix(in srgb, var(--sw-accent) 32%, var(--sw-border));
  --sw-hover: var(--dsw-alias-interactive-bg-hover, rgba(38, 49, 72, 0.06));
  --sw-active: var(--dsw-alias-interactive-bg-active, rgba(38, 49, 72, 0.1));
  --sw-green: var(--dsw-alias-state-success-primary, #22c55e);
  --sw-green-soft: color-mix(in srgb, var(--sw-green) 13%, transparent);
  --sw-amber: var(--dsw-alias-state-warn-primary, #f59e0b);
  --sw-amber-ink: var(--dsw-alias-state-warn-label, #d97706);
  --sw-amber-soft: color-mix(in srgb, var(--sw-amber) 14%, transparent);
  --sw-red: var(--dsw-alias-state-error-primary, #ef4444);
  --sw-red-soft: color-mix(in srgb, var(--sw-red) 12%, transparent);
  --sw-violet: var(--dsw-alias-state-done-primary, #7c3aed);
  --sw-violet-soft: color-mix(in srgb, var(--sw-violet) 12%, transparent);
  --sw-font: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif);
  --sw-code-font: var(--ds-font-family-code, "SF Mono", "JetBrains Mono", Consolas, monospace);
  --sw-radius-sm: var(--dsw-radius-sm, 8px);
  --sw-radius-md: var(--dsw-radius-md, 12px);
  --sw-radius-lg: var(--dsw-radius-lg, 16px);

  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  min-width: 0;
  background: var(--sw-bg);
  color: var(--sw-ink);
  font-family: var(--sw-font);
  font-size: 13px;
  line-height: 1.45;
  overflow: hidden;
}

.dsh-swarm-root *,
.dsh-swarm-root *::before,
.dsh-swarm-root *::after {
  box-sizing: border-box;
}

/* Tab Title Chip */
.dsh-swarm-tab-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.dsh-swarm-tab-icon {
  flex: none;
  color: var(--dsw-alias-label-tertiary, #737b86);
}

.dsh-swarm-tab-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 16px;
  height: 16px;
  padding: 0 5px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary, #22c55e) 16%, transparent);
  color: var(--dsw-alias-state-success-primary, #22c55e);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

/* Empty State */
.dsh-swarm-empty-wrap {
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 18px;
  overflow-y: auto;
}

.dsh-swarm-empty-card {
  width: 100%;
  max-width: 390px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
  padding: 26px 22px;
  border-radius: var(--sw-radius-lg);
  background: var(--sw-card);
  border: 1px solid var(--sw-border);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.04);
}

.dsh-swarm-empty-emblem {
  width: 48px;
  height: 48px;
  border-radius: 14px;
  display: grid;
  place-items: center;
  background: var(--sw-accent-soft);
  color: var(--sw-accent);
  border: 1px solid var(--sw-accent-border);
}

.dsh-swarm-empty-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--sw-ink);
}

.dsh-swarm-empty-sub {
  margin: 0;
  font-size: 12.5px;
  color: var(--sw-ink-2);
}

.dsh-swarm-empty-cmd {
  width: 100%;
  padding: 9px 12px;
  border-radius: var(--sw-radius-sm);
  background: var(--sw-surface-2);
  border: 1px solid var(--sw-border-subtle);
  font-family: var(--sw-code-font);
  font-size: 12px;
  color: var(--sw-ink);
  user-select: all;
}

.dsh-swarm-empty-badges {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  margin-top: 2px;
}

.dsh-swarm-feature-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  color: var(--sw-ink-2);
  background: var(--sw-surface-2);
  border: 1px solid var(--sw-border-subtle);
}

/* Header */
.dsh-swarm-header {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px 10px;
  border-bottom: 1px solid var(--sw-border-subtle);
  background: var(--sw-surface);
}

.dsh-swarm-header-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}

.dsh-swarm-title-group {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex: 1 1 auto;
}

.dsh-swarm-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--sw-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-swarm-title-edit-form {
  display: flex;
  align-items: center;
  gap: 5px;
  flex: 1 1 auto;
  min-width: 0;
}

.dsh-swarm-input {
  width: 100%;
  min-width: 0;
  padding: 4px 8px;
  border-radius: 7px;
  border: 1px solid var(--sw-border);
  background: var(--sw-surface-2);
  color: var(--sw-ink);
  font-family: inherit;
  font-size: 12.5px;
  outline: none;
  transition: border-color 140ms ease, box-shadow 140ms ease;
}

.dsh-swarm-input:focus {
  border-color: var(--sw-accent);
  box-shadow: 0 0 0 2px var(--sw-accent-soft);
}

.dsh-swarm-header-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.dsh-swarm-pills {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.dsh-swarm-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  line-height: 1.4;
  border: 1px solid var(--sw-border-subtle);
  background: var(--sw-surface-2);
  color: var(--sw-ink-2);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.dsh-swarm-pill.is-working {
  background: var(--sw-green-soft);
  border-color: color-mix(in srgb, var(--sw-green) 30%, transparent);
  color: var(--sw-green);
}

.dsh-swarm-pill.is-waiting {
  background: var(--sw-amber-soft);
  border-color: color-mix(in srgb, var(--sw-amber) 30%, transparent);
  color: var(--sw-amber-ink);
}

.dsh-swarm-pill.is-done {
  background: var(--sw-violet-soft);
  border-color: color-mix(in srgb, var(--sw-violet) 28%, transparent);
  color: var(--sw-violet);
}

.dsh-swarm-pill.is-seq {
  font-family: var(--sw-code-font);
  font-size: 11px;
  color: var(--sw-ink-3);
}

.dsh-swarm-actions-row {
  display: flex;
  align-items: center;
  gap: 5px;
  flex: none;
}

/* Status Dots */
.dsh-swarm-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: none;
  display: inline-block;
  background: var(--sw-ink-3);
}

.dsh-swarm-dot.working {
  background: var(--sw-green);
  box-shadow: 0 0 0 0 color-mix(in srgb, var(--sw-green) 50%, transparent);
  animation: dsh-swarm-pulse 1.8s ease-out infinite;
}

.dsh-swarm-dot.waiting {
  background: var(--sw-amber);
}

.dsh-swarm-dot.stopped {
  background: var(--sw-ink-3);
  opacity: 0.65;
}

.dsh-swarm-dot.killed {
  background: var(--sw-red);
  opacity: 0.55;
}

@keyframes dsh-swarm-pulse {
  0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--sw-green) 55%, transparent); }
  70% { box-shadow: 0 0 0 5px transparent; }
  100% { box-shadow: 0 0 0 0 transparent; }
}

@media (prefers-reduced-motion: reduce) {
  .dsh-swarm-dot.working {
    animation: none;
  }
}

/* Buttons */
.dsh-swarm-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 26px;
  padding: 0 9px;
  border-radius: 7px;
  border: 1px solid var(--sw-border);
  background: var(--sw-surface-2);
  color: var(--sw-ink-2);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
}

.dsh-swarm-btn:hover:not(:disabled) {
  background: var(--sw-hover);
  color: var(--sw-ink);
  border-color: var(--sw-border-strong);
}

.dsh-swarm-btn:disabled {
  opacity: 0.48;
  cursor: default;
}

.dsh-swarm-btn.is-icon {
  width: 26px;
  padding: 0;
}

.dsh-swarm-btn.is-primary {
  background: var(--sw-accent);
  border-color: var(--sw-accent);
  color: #ffffff;
}

.dsh-swarm-btn.is-primary:hover:not(:disabled) {
  background: color-mix(in srgb, var(--sw-accent) 88%, #000000);
  border-color: color-mix(in srgb, var(--sw-accent) 88%, #000000);
  color: #ffffff;
}

.dsh-swarm-btn.is-danger {
  color: var(--sw-red);
  border-color: color-mix(in srgb, var(--sw-red) 34%, var(--sw-border));
  background: var(--sw-red-soft);
}

.dsh-swarm-btn.is-danger:hover:not(:disabled) {
  background: color-mix(in srgb, var(--sw-red) 20%, transparent);
  color: var(--sw-red);
}

.dsh-swarm-btn.is-sm {
  height: 23px;
  padding: 0 7px;
  font-size: 11px;
  border-radius: 6px;
}

/* Segmented Navigation */
.dsh-swarm-seg {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 3px;
  padding: 3px;
  border-radius: 10px;
  background: var(--sw-surface-2);
  border: 1px solid var(--sw-border-subtle);
}

.dsh-swarm-seg-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 28px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--sw-ink-2);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background 140ms ease, color 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
}

.dsh-swarm-seg-btn:hover:not(.is-active) {
  color: var(--sw-ink);
  background: color-mix(in srgb, var(--sw-surface) 55%, transparent);
}

.dsh-swarm-seg-btn.is-active {
  background: var(--sw-surface);
  color: var(--sw-ink);
  font-weight: 600;
  border-color: var(--sw-border-subtle);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);
}

.dsh-swarm-seg-count {
  padding: 0 5px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  background: var(--sw-surface-3);
  color: var(--sw-ink-2);
}

.dsh-swarm-seg-btn.is-active .dsh-swarm-seg-count {
  background: var(--sw-accent-soft);
  color: var(--sw-accent);
}

/* Notice banner */
.dsh-swarm-notice {
  margin: 8px 14px 0;
  padding: 7px 10px;
  border-radius: 8px;
  font-size: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  background: var(--sw-accent-soft);
  border: 1px solid var(--sw-accent-border);
  color: var(--sw-ink);
}

.dsh-swarm-notice.is-error {
  background: var(--sw-red-soft);
  border-color: color-mix(in srgb, var(--sw-red) 35%, transparent);
  color: var(--sw-red);
}

/* Scrollable body */
.dsh-swarm-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.dsh-swarm-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dsh-swarm-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.dsh-swarm-section-title {
  margin: 0;
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--sw-ink-3);
  text-transform: uppercase;
}

.dsh-swarm-link-btn {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--sw-accent);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
}

.dsh-swarm-link-btn:hover {
  text-decoration: underline;
}

/* Goal Card */
.dsh-swarm-goal-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border-radius: var(--sw-radius-md);
  background: var(--sw-card);
  border: 1px solid var(--sw-border);
  overflow: hidden;
}

.dsh-swarm-goal-card::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: linear-gradient(90deg, var(--sw-accent), var(--sw-green));
  opacity: 0.85;
}

.dsh-swarm-goal-eyebrow {
  font-size: 11px;
  font-weight: 600;
  color: var(--sw-accent);
  letter-spacing: 0.03em;
}

.dsh-swarm-goal-title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
  color: var(--sw-ink);
  line-height: 1.35;
}

.dsh-swarm-goal-line {
  margin: 0;
  font-size: 12.5px;
  color: var(--sw-ink-2);
  line-height: 1.45;
}

.dsh-swarm-progress-track {
  display: flex;
  height: 5px;
  border-radius: 999px;
  overflow: hidden;
  background: var(--sw-surface-3);
  gap: 1px;
}

.dsh-swarm-progress-seg.working { background: var(--sw-green); }
.dsh-swarm-progress-seg.waiting { background: var(--sw-amber); }
.dsh-swarm-progress-seg.stopped { background: var(--sw-ink-3); opacity: 0.5; }

.dsh-swarm-goal-foot {
  font-size: 11.5px;
  color: var(--sw-ink-3);
  font-variant-numeric: tabular-nums;
}

/* Thread Cards */
.dsh-swarm-threads {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dsh-swarm-thread-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 11px 12px;
  border-radius: var(--sw-radius-md);
  background: var(--sw-card);
  border: 1px solid var(--sw-border);
}

.dsh-swarm-thread-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--sw-ink);
}

.dsh-swarm-thread-goal {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--sw-ink-2);
}

.dsh-swarm-thread-tasks {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.dsh-swarm-member-chip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  text-align: left;
  padding: 6px 9px;
  border-radius: 8px;
  border: 1px solid var(--sw-border-subtle);
  background: var(--sw-surface);
  color: var(--sw-ink);
  font-family: inherit;
  font-size: 12px;
  transition: background 120ms ease, border-color 120ms ease;
}

.dsh-swarm-member-chip.is-clickable {
  cursor: pointer;
}

.dsh-swarm-member-chip.is-clickable:hover {
  background: var(--sw-hover);
  border-color: var(--sw-accent-border);
}

.dsh-swarm-member-chip.is-killed {
  opacity: 0.65;
}

.dsh-swarm-member-chip-left {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex: 1 1 auto;
}

.dsh-swarm-member-chip-name {
  font-family: var(--sw-code-font);
  font-size: 11.5px;
  font-weight: 600;
  color: var(--sw-ink);
  flex: none;
}

.dsh-swarm-member-chip.is-killed .dsh-swarm-member-chip-name {
  text-decoration: line-through;
}

.dsh-swarm-member-chip-task {
  color: var(--sw-ink-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-swarm-member-chip-arrow {
  flex: none;
  color: var(--sw-ink-3);
  font-size: 11px;
}

/* Roster Cards */
.dsh-swarm-roster {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dsh-swarm-member-card {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 10px 12px;
  border-radius: var(--sw-radius-md);
  background: var(--sw-card);
  border: 1px solid var(--sw-border);
  transition: border-color 140ms ease;
}

.dsh-swarm-member-card.is-working {
  border-color: color-mix(in srgb, var(--sw-green) 32%, var(--sw-border));
}

.dsh-swarm-member-card.is-killed {
  opacity: 0.72;
}

.dsh-swarm-member-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.dsh-swarm-member-ident {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex: 1 1 auto;
}

.dsh-swarm-member-name {
  font-family: var(--sw-code-font);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--sw-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-swarm-member-card.is-killed .dsh-swarm-member-name {
  text-decoration: line-through;
  color: var(--sw-ink-3);
}

.dsh-swarm-role-tag {
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--sw-surface-3);
  color: var(--sw-ink-2);
  flex: none;
}

.dsh-swarm-member-brief {
  margin: 0;
  font-size: 12px;
  color: var(--sw-ink-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.dsh-swarm-member-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.dsh-swarm-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 11px;
  background: var(--sw-surface-2);
  border: 1px solid var(--sw-border-subtle);
  color: var(--sw-ink-2);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-swarm-tag.is-channel {
  color: var(--sw-accent);
  background: var(--sw-accent-soft);
  border-color: transparent;
}

.dsh-swarm-model-select {
  height: 22px;
  max-width: 190px;
  padding: 0 6px;
  border-radius: 5px;
  border: 1px solid var(--sw-border);
  background: var(--sw-surface);
  color: var(--sw-ink);
  font-family: var(--sw-code-font);
  font-size: 11px;
  cursor: pointer;
}

.dsh-swarm-member-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 4px;
  border-top: 1px solid var(--sw-border-subtle);
}

.dsh-swarm-member-seq {
  font-size: 11px;
  color: var(--sw-ink-3);
  font-variant-numeric: tabular-nums;
}

.dsh-swarm-member-actions {
  display: flex;
  align-items: center;
  gap: 5px;
}

/* Screenshot Filmstrip & Timeline */
.dsh-swarm-filmstrip {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 4px;
  scroll-snap-type: x proximity;
  scrollbar-width: thin;
}

.dsh-swarm-shot-card {
  flex: 0 0 168px;
  scroll-snap-align: start;
  display: flex;
  flex-direction: column;
  border-radius: 9px;
  overflow: hidden;
  border: 1px solid var(--sw-border);
  background: var(--sw-card);
  cursor: pointer;
  padding: 0;
  text-align: left;
  font-family: inherit;
  transition: transform 140ms ease, border-color 140ms ease;
}

.dsh-swarm-shot-card:hover {
  transform: translateY(-1px);
  border-color: var(--sw-accent-border);
}

.dsh-swarm-shot-thumb-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 10;
  background: var(--sw-surface-3);
  overflow: hidden;
}

.dsh-swarm-shot-thumb {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.dsh-swarm-shot-badges {
  position: absolute;
  left: 6px;
  right: 6px;
  bottom: 6px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  pointer-events: none;
}

.dsh-swarm-shot-badge {
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(15, 17, 21, 0.72);
  color: #ffffff;
  font-size: 10px;
  font-weight: 500;
  backdrop-filter: blur(6px);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-swarm-shot-caption {
  padding: 6px 8px;
  font-size: 11.5px;
  color: var(--sw-ink-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  width: 100%;
}

.dsh-swarm-timeline-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 10px;
}

.dsh-swarm-timeline-grid .dsh-swarm-shot-card {
  flex: none;
  width: 100%;
}

/* Board View */
.dsh-swarm-board-wrap {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.dsh-swarm-board-filters {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--sw-border-subtle);
  background: var(--sw-surface);
}

.dsh-swarm-channel-row {
  display: flex;
  align-items: center;
  gap: 5px;
  overflow-x: auto;
  scrollbar-width: none;
}

.dsh-swarm-channel-row::-webkit-scrollbar {
  display: none;
}

.dsh-swarm-chip-btn {
  flex: none;
  height: 24px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid var(--sw-border);
  background: var(--sw-surface-2);
  color: var(--sw-ink-2);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}

.dsh-swarm-chip-btn:hover {
  background: var(--sw-hover);
  color: var(--sw-ink);
}

.dsh-swarm-chip-btn.is-active {
  background: var(--sw-accent-soft);
  border-color: var(--sw-accent-border);
  color: var(--sw-accent);
  font-weight: 600;
}

.dsh-swarm-filter-tools {
  display: flex;
  align-items: center;
  gap: 6px;
}

.dsh-swarm-feed {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dsh-swarm-post {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 11px;
  border-radius: var(--sw-radius-md);
  background: var(--sw-card);
  border: 1px solid var(--sw-border);
}

.dsh-swarm-post.is-done {
  border-left: 3px solid var(--sw-green);
}

.dsh-swarm-post.is-stall {
  border-left: 3px solid var(--sw-amber);
}

.dsh-swarm-post.is-error {
  border-left: 3px solid var(--sw-red);
}

.dsh-swarm-post-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.dsh-swarm-post-author-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.dsh-swarm-avatar-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex: none;
}

.dsh-swarm-post-author {
  font-family: var(--sw-code-font);
  font-size: 12px;
  font-weight: 600;
  color: var(--sw-ink);
}

.dsh-swarm-post-seq {
  font-family: var(--sw-code-font);
  font-size: 11px;
  color: var(--sw-ink-3);
}

.dsh-swarm-post-time {
  font-size: 11px;
  color: var(--sw-ink-3);
  font-variant-numeric: tabular-nums;
  flex: none;
}

.dsh-swarm-post-body {
  font-size: 12.5px;
  line-height: 1.52;
  color: var(--sw-ink);
  white-space: pre-wrap;
  word-break: break-word;
}

.dsh-swarm-mention-chip {
  display: inline-block;
  padding: 0 5px;
  margin: 0 1px;
  border-radius: 5px;
  background: var(--sw-accent-soft);
  color: var(--sw-accent);
  font-family: var(--sw-code-font);
  font-size: 11.5px;
  font-weight: 500;
}

.dsh-swarm-tag-pill {
  display: inline-block;
  padding: 0 6px;
  margin: 0 2px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
}

.dsh-swarm-tag-pill.is-done {
  background: var(--sw-green-soft);
  color: var(--sw-green);
}

.dsh-swarm-tag-pill.is-stall {
  background: var(--sw-amber-soft);
  color: var(--sw-amber-ink);
}

.dsh-swarm-tag-pill.is-error {
  background: var(--sw-red-soft);
  color: var(--sw-red);
}

.dsh-swarm-post-shots {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 2px;
}

.dsh-swarm-post-shot-btn {
  padding: 0;
  border: 1px solid var(--sw-border);
  border-radius: 7px;
  overflow: hidden;
  background: var(--sw-surface-2);
  cursor: pointer;
  width: 112px;
  height: 70px;
}

.dsh-swarm-post-shot-btn img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

/* Composer */
.dsh-swarm-composer {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 14px 12px;
  border-top: 1px solid var(--sw-border-subtle);
  background: var(--sw-surface);
}

.dsh-swarm-composer-bar {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

.dsh-swarm-channel-select {
  height: 23px;
  padding: 0 6px;
  border-radius: 6px;
  border: 1px solid var(--sw-border);
  background: var(--sw-surface-2);
  color: var(--sw-ink);
  font-family: var(--sw-code-font);
  font-size: 11px;
}

.dsh-swarm-composer-row {
  display: flex;
  align-items: flex-end;
  gap: 7px;
}

.dsh-swarm-textarea {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 36px;
  max-height: 110px;
  resize: vertical;
  padding: 7px 10px;
  border-radius: 9px;
  border: 1px solid var(--sw-border);
  background: var(--sw-surface-2);
  color: var(--sw-ink);
  font-family: inherit;
  font-size: 12.5px;
  line-height: 1.4;
  outline: none;
}

.dsh-swarm-textarea:focus {
  border-color: var(--sw-accent);
  box-shadow: 0 0 0 2px var(--sw-accent-soft);
}

/* Lightbox Modal */
.dsh-swarm-lightbox {
  position: fixed;
  inset: 0;
  z-index: 2147482000;
  background: rgba(8, 10, 14, 0.84);
  backdrop-filter: blur(10px);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px;
  gap: 12px;
}

.dsh-swarm-lightbox-img {
  max-width: min(92vw, 1120px);
  max-height: 76vh;
  border-radius: 12px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.55);
  background: #000000;
  object-fit: contain;
}

.dsh-swarm-lightbox-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  max-width: min(92vw, 760px);
  width: 100%;
  padding: 8px 14px;
  border-radius: 12px;
  background: rgba(24, 26, 32, 0.88);
  border: 1px solid rgba(255, 255, 255, 0.12);
  color: #f4f6f9;
  font-size: 12.5px;
}

/* Defensive Tool Card Row (matches DSH DisclosureRow & ToolRow) */
.dsh-swarm-tool-root {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
}

.dsh-swarm-tool-row {
  display: flex;
  align-items: center;
  height: calc(24px + var(--dsh-content-font-delta, 0px));
  min-width: 0;
  color: var(--dsw-alias-label-tertiary, #737b86);
  font-size: var(--dsh-content-font-size-secondary, 13px);
  line-height: calc(24px + var(--dsh-content-font-delta, 0px));
  transition: color 100ms ease;
}

.dsh-swarm-tool-row.is-expandable {
  cursor: pointer;
}

.dsh-swarm-tool-row.is-expandable:hover {
  color: var(--dsw-alias-label-secondary, #4b5563);
}

.dsh-swarm-tool-leading {
  position: relative;
  flex: none;
  width: calc(16px + var(--dsh-content-font-delta, 0px));
  height: calc(16px + var(--dsh-content-font-delta, 0px));
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-right: 6px;
}

.dsh-swarm-tool-title {
  flex: none;
  font-weight: 400;
}

.dsh-swarm-tool-sep {
  flex: none;
  width: 2px;
  height: 2px;
  border-radius: 1px;
  margin: 0 8px;
  background: var(--dsw-alias-label-caption, #9ca3af);
}

.dsh-swarm-tool-summary {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-swarm-tool-summary.is-error {
  color: var(--dsw-alias-state-error-primary, #ef4444);
}

.dsh-swarm-tool-summary.is-stopped {
  color: var(--dsw-alias-state-warn-label, #d97706);
}

.dsh-swarm-tool-summary.is-running {
  color: var(--dsw-alias-label-secondary, #4b5563);
}

.dsh-swarm-tool-card {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  column-gap: 14px;
  margin: 4px 0 4px 4px;
  border: 0.5px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.06));
  border-radius: var(--dsw-radius-lg, 16px);
  background: var(--dsw-alias-markdown-code-block, #f8fafc);
  font-family: var(--ds-font-family-code, monospace);
  font-size: 12px;
}

.dsh-swarm-tool-section {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  align-items: baseline;
  padding: 10px 14px;
  max-height: 150px;
  overflow-y: auto;
}

.dsh-swarm-tool-section + .dsh-swarm-tool-section {
  border-top: 0.5px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1));
}

.dsh-swarm-tool-label {
  color: var(--dsw-alias-label-caption, #9ca3af);
  user-select: none;
}

.dsh-swarm-tool-text {
  min-width: 0;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--dsw-alias-label-secondary, #4b5563);
}

.dsh-swarm-tool-text.is-error {
  color: var(--dsw-alias-state-error-primary, #ef4444);
}
`

let styleUsers = 0
let mountedEl = null

export function mountSwarmStyles() {
  if (typeof document === 'undefined' || !document.head) {
    return () => {}
  }
  styleUsers += 1
  if (!mountedEl) {
    const existing = document.querySelector(`style[data-plugin="${STYLE_OWNER_ID}"]`)
    if (existing) {
      mountedEl = existing
    } else {
      mountedEl = document.createElement('style')
      mountedEl.setAttribute('data-plugin', STYLE_OWNER_ID)
      mountedEl.textContent = SWARM_CSS
      document.head.appendChild(mountedEl)
    }
  }
  let released = false
  return () => {
    if (released) return
    released = true
    styleUsers = Math.max(0, styleUsers - 1)
    if (styleUsers === 0 && mountedEl) {
      try {
        mountedEl.remove()
      } catch {
        // Ignore DOM removal errors.
      }
      mountedEl = null
    }
  }
}
