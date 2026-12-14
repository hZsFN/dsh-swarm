/**
 * Adaptive dark/light stylesheet for `dsh-swarm` using official DSH `--dsw-*`
 * design tokens with Antigravity Swarm UI visual hierarchy and layout craft.
 */

export const STYLE_OWNER_ID = 'dsh-swarm'

export const SWARM_CSS = `
.dsh-swarm-root {
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  min-width: 0;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font: var(--dsw-font-xs-13);
  overflow: hidden;
}

/* When mounted inside DSH conversation.view with composer overlay, reserve
   bottom clearance so the floating chat composer never covers Swarm controls. */
.dsh-swarm-root[data-conversation-composer-overlay] {
  background: var(--dsw-alias-bg-base);
  padding-bottom: calc(var(--dsh-composer-height, 152px) + 8px);
}

.dsh-swarm-root *,
.dsh-swarm-root *::before,
.dsh-swarm-root *::after {
  box-sizing: border-box;
}

.dsh-swarm-root ::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.dsh-swarm-root ::-webkit-scrollbar-thumb {
  background: var(--dsw-alias-scrollbar-bg-l2);
  border-radius: 9999px;
}

.dsh-swarm-root ::-webkit-scrollbar-thumb:hover {
  background: var(--dsw-alias-scrollbar-hover-l2);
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
  color: var(--dsw-alias-label-tertiary);
}

.dsh-swarm-tab-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 16px;
  height: 16px;
  padding: 0 5px;
  border-radius: 9999px;
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 16%, transparent);
  color: var(--dsw-alias-state-success-primary);
  font: var(--dsw-font-xxxs-strong-11);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

/* Empty State */
.dsh-swarm-empty-wrap {
  flex: 1 1 0;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 18px;
  overflow-y: auto;
  overscroll-behavior-y: none;
}

.dsh-swarm-empty-card {
  width: 100%;
  max-width: 390px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
  padding: 24px 22px;
  border-radius: var(--dsw-radius-lg);
  background: var(--dsw-alias-card-fill);
  border: 1px solid var(--dsw-alias-border-l2);
  box-shadow: 0 4px 20px var(--dsw-alias-bg-mask-2);
}

.dsh-swarm-empty-emblem {
  width: 48px;
  height: 48px;
  border-radius: var(--dsw-radius-md);
  display: grid;
  place-items: center;
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
  color: var(--dsw-alias-state-business-primary);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-business-primary) 28%, var(--dsw-alias-border-l2));
}

.dsh-swarm-empty-title {
  margin: 0;
  font: var(--dsw-font-markdown-h4);
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}

.dsh-swarm-empty-sub {
  margin: 0;
  font: var(--dsw-font-xxs-12);
  color: var(--dsw-alias-label-secondary);
}

.dsh-swarm-empty-sub.is-centered {
  text-align: center;
  max-width: 320px;
}

.dsh-swarm-empty-cmd {
  width: 100%;
  padding: 9px 12px;
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1);
  font-family: var(--dsw-font-markdown-code-font-family);
  font-size: var(--dsw-font-xxs-12-font-size);
  color: var(--dsw-alias-label-primary);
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
  border-radius: 9999px;
  font: var(--dsw-font-xxxs-strong-11);
  color: var(--dsw-alias-label-secondary);
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1);
}

/* Header */
.dsh-swarm-header {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px 10px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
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
  font: var(--dsw-font-s-strong-14);
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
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
  border-radius: var(--dsw-radius-sm);
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font: var(--dsw-font-xxs-12);
  outline: none;
  transition: border-color 140ms ease, box-shadow 140ms ease;
}

.dsh-swarm-input:focus {
  border-color: var(--dsw-alias-state-business-primary);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary) 16%, transparent);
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
  border-radius: 9999px;
  font: var(--dsw-font-xxxs-strong-11);
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.dsh-swarm-pill.is-working {
  background: var(--dsw-alias-state-success-tertiary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 30%, transparent);
  color: var(--dsw-alias-state-success-primary);
}

.dsh-swarm-pill.is-waiting {
  background: var(--dsw-alias-state-warn-tertiary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 30%, transparent);
  color: var(--dsw-alias-state-warn-label);
}

.dsh-swarm-pill.is-done {
  background: color-mix(in srgb, var(--dsw-alias-state-done-primary) 14%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-state-done-primary) 30%, transparent);
  color: var(--dsw-alias-state-done-primary);
}

.dsh-swarm-pill.is-seq {
  font-family: var(--dsw-font-markdown-code-font-family);
  font-size: var(--dsw-font-xxxs-11-font-size);
  color: var(--dsw-alias-label-tertiary);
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
  border-radius: 9999px;
  flex: none;
  display: inline-block;
  background: var(--dsw-alias-state-idle-primary);
}

.dsh-swarm-dot.working {
  background: var(--dsw-alias-state-success-primary);
  box-shadow: 0 0 0 0 color-mix(in srgb, var(--dsw-alias-state-success-primary) 50%, transparent);
  animation: dsh-swarm-pulse 1.8s ease-out infinite;
}

.dsh-swarm-dot.waiting {
  background: var(--dsw-alias-state-warn-primary);
}

.dsh-swarm-dot.stopped {
  background: var(--dsw-alias-state-idle-primary);
  opacity: 0.65;
}

.dsh-swarm-dot.killed {
  background: var(--dsw-alias-state-error-primary);
  opacity: 0.55;
}

@keyframes dsh-swarm-pulse {
  0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--dsw-alias-state-success-primary) 55%, transparent); }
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
  border-radius: var(--dsw-radius-sm);
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font: var(--dsw-font-xxs-strong-12);
  cursor: pointer;
  white-space: nowrap;
  transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
}

.dsh-swarm-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
  border-color: var(--dsw-alias-border-l3);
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
  background: var(--dsw-alias-button-primary-fill);
  border-color: var(--dsw-alias-button-primary-fill);
  color: var(--dsw-alias-label-primary-foreground);
}

.dsh-swarm-btn.is-primary:hover:not(:disabled) {
  background: var(--dsw-alias-button-primary-hover);
  border-color: var(--dsw-alias-button-primary-hover);
  color: var(--dsw-alias-label-primary-foreground);
}

.dsh-swarm-btn.is-danger {
  color: var(--dsw-alias-state-error-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 34%, var(--dsw-alias-border-l2));
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent);
}

.dsh-swarm-btn.is-danger:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover-danger);
  color: var(--dsw-alias-state-error-primary);
}

.dsh-swarm-btn.is-sm {
  height: 23px;
  padding: 0 7px;
  font: var(--dsw-font-xxxs-strong-11);
  border-radius: var(--dsw-radius-xs);
}

/* Segmented Navigation */
.dsh-swarm-seg {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 3px;
  padding: 3px;
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1);
}

.dsh-swarm-seg-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 28px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: var(--dsw-font-xxs-strong-12);
  cursor: pointer;
  white-space: nowrap;
  transition: background 140ms ease, color 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
}

.dsh-swarm-seg-btn:hover:not(.is-active) {
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-interactive-bg-hover);
}

.dsh-swarm-seg-btn.is-active {
  background: var(--dsw-alias-button-ghost-active-fill);
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
  border-color: var(--dsw-alias-button-ghost-active-border);
  box-shadow: 0 1px 3px var(--dsw-alias-bg-mask-2);
}

.dsh-swarm-seg-count {
  padding: 0 5px;
  border-radius: 9999px;
  font: var(--dsw-font-xxxs-strong-11);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  background: var(--dsw-alias-bg-layer-3);
  color: var(--dsw-alias-label-secondary);
}

.dsh-swarm-seg-btn.is-active .dsh-swarm-seg-count {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 14%, transparent);
  color: var(--dsw-alias-state-business-primary);
}

/* Notice banner */
.dsh-swarm-notice {
  margin: 8px 14px 0;
  padding: 7px 10px;
  border-radius: var(--dsw-radius-sm);
  font: var(--dsw-font-xxs-12);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-business-primary) 28%, var(--dsw-alias-border-l2));
  color: var(--dsw-alias-label-primary);
}

.dsh-swarm-notice.is-error {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent);
  color: var(--dsw-alias-state-error-primary);
}

.dsh-swarm-notice.is-full {
  margin: 0;
  width: 100%;
}

/* Scrollable body */
.dsh-swarm-body {
  flex: 1 1 0;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: none;
  padding: 12px 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.dsh-swarm-section {
  display: flex;
  flex-direction: column;
  flex: 0 0 auto;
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
  font: var(--dsw-font-xxxs-strong-11);
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--dsw-alias-label-tertiary);
  text-transform: uppercase;
}

.dsh-swarm-link-btn {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--dsw-alias-link);
  font: var(--dsw-font-xxxs-strong-11);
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
  /* The card lives inside a scrollable flex column and must not shrink: with
     the default flex-shrink it collapsed to a few pixels in short viewports and
     overflow:hidden then clipped the goal title, goal line, progress bar and
     counter away, leaving only the eyebrow visible. */
  flex: 0 0 auto;
  gap: 8px;
  padding: 12px 14px;
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-card-fill);
  border: 1px solid var(--dsw-alias-border-l2);
  overflow: hidden;
}

.dsh-swarm-goal-card::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: linear-gradient(90deg, var(--dsw-alias-state-business-primary), var(--dsw-alias-state-success-primary));
  opacity: 0.85;
}

.dsh-swarm-goal-eyebrow {
  font: var(--dsw-font-xxxs-strong-11);
  font-weight: 600;
  color: var(--dsw-alias-state-business-primary);
  letter-spacing: 0.03em;
}

.dsh-swarm-goal-title {
  margin: 0;
  font: var(--dsw-font-markdown-h4);
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  line-height: 1.35;
}

.dsh-swarm-goal-line {
  margin: 0;
  font: var(--dsw-font-xxs-12);
  color: var(--dsw-alias-label-secondary);
}

.dsh-swarm-progress-track {
  display: flex;
  height: 5px;
  border-radius: 9999px;
  overflow: hidden;
  background: var(--dsw-alias-bg-layer-3);
  gap: 1px;
}

.dsh-swarm-progress-seg.working { background: var(--dsw-alias-state-success-primary); }
.dsh-swarm-progress-seg.waiting { background: var(--dsw-alias-state-warn-primary); }
.dsh-swarm-progress-seg.stopped { background: var(--dsw-alias-state-idle-primary); opacity: 0.5; }

.dsh-swarm-goal-foot {
  font: var(--dsw-font-xxxs-11);
  color: var(--dsw-alias-label-tertiary);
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
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-card-fill);
  border: 1px solid var(--dsw-alias-border-l2);
}

.dsh-swarm-thread-title {
  margin: 0;
  font: var(--dsw-font-xs-strong-13);
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}

.dsh-swarm-thread-goal {
  margin: 2px 0 0;
  font: var(--dsw-font-xxs-12);
  color: var(--dsw-alias-label-secondary);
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
  border-radius: var(--dsw-radius-sm);
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: var(--dsw-font-xxs-12);
  transition: background 120ms ease, border-color 120ms ease;
}

.dsh-swarm-member-chip.is-clickable {
  cursor: pointer;
}

.dsh-swarm-member-chip.is-clickable:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 34%, var(--dsw-alias-border-l2));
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
  font-family: var(--dsw-font-markdown-code-font-family);
  font-size: var(--dsw-font-xxxs-11-font-size);
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  flex: none;
}

.dsh-swarm-member-chip.is-killed .dsh-swarm-member-chip-name {
  text-decoration: line-through;
}

.dsh-swarm-member-chip-task {
  color: var(--dsw-alias-label-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-swarm-member-chip-arrow {
  flex: none;
  color: var(--dsw-alias-label-tertiary);
  font: var(--dsw-font-xxxs-11);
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
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-card-fill);
  border: 1px solid var(--dsw-alias-border-l2);
  transition: border-color 140ms ease;
}

.dsh-swarm-member-card.is-working {
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 34%, var(--dsw-alias-border-l2));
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
  font-family: var(--dsw-font-markdown-code-font-family);
  font-size: var(--dsw-font-xxs-12-font-size);
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-swarm-member-card.is-killed .dsh-swarm-member-name {
  text-decoration: line-through;
  color: var(--dsw-alias-label-tertiary);
}

.dsh-swarm-role-tag {
  font: var(--dsw-font-xxxs-11);
  padding: 1px 6px;
  border-radius: var(--dsw-radius-xs);
  background: var(--dsw-alias-bg-layer-3);
  color: var(--dsw-alias-label-secondary);
  flex: none;
}

.dsh-swarm-member-brief {
  margin: 0;
  font: var(--dsw-font-xxs-12);
  color: var(--dsw-alias-label-secondary);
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
  border-radius: var(--dsw-radius-xs);
  font: var(--dsw-font-xxxs-11);
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-swarm-tag.is-channel {
  color: var(--dsw-alias-state-business-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
  border-color: transparent;
}

.dsh-swarm-tag.is-model {
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-layer-2);
}

/* Scoped Per-Worker Model Editor */
.dsh-swarm-model-editor {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l2);
}

.dsh-swarm-model-editor-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.dsh-swarm-model-editor-title {
  font: var(--dsw-font-xxxs-strong-11);
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}

.dsh-swarm-model-editor-hint {
  font: var(--dsw-font-xxxs-11);
  color: var(--dsw-alias-label-tertiary);
}

.dsh-swarm-model-editor-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.dsh-swarm-model-select {
  flex: 1 1 180px;
  min-width: 0;
  height: 26px;
  padding: 0 7px;
  border-radius: var(--dsw-radius-xs);
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-markdown-code-font-family);
  font-size: var(--dsw-font-xxxs-11-font-size);
  cursor: pointer;
}

.dsh-swarm-member-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 4px;
  border-top: 1px solid var(--dsw-alias-border-l1);
}

.dsh-swarm-member-seq {
  font: var(--dsw-font-xxxs-11);
  color: var(--dsw-alias-label-tertiary);
  font-variant-numeric: tabular-nums;
}

.dsh-swarm-member-actions {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  justify-content: flex-end;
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
  border-radius: var(--dsw-radius-sm);
  overflow: hidden;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-card-fill);
  cursor: pointer;
  padding: 0;
  text-align: left;
  font-family: inherit;
  transition: transform 140ms ease, border-color 140ms ease;
}

.dsh-swarm-shot-card:hover {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 34%, var(--dsw-alias-border-l2));
}

.dsh-swarm-shot-thumb-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 10;
  background: var(--dsw-alias-bg-layer-3);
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
  border-radius: 9999px;
  background: color-mix(in srgb, var(--dsw-alias-hovercard-bg) 82%, transparent);
  color: var(--dsw-alias-hovercard-label-primary);
  font: var(--dsw-font-xxxs-strong-11);
  backdrop-filter: blur(6px);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-swarm-shot-caption {
  padding: 6px 8px;
  font: var(--dsw-font-xxxs-11);
  color: var(--dsw-alias-label-secondary);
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
  flex: 1 1 0;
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
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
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
  border-radius: 9999px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font: var(--dsw-font-xxxs-strong-11);
  cursor: pointer;
  white-space: nowrap;
}

.dsh-swarm-chip-btn.is-sm {
  height: 22px;
  padding: 0 7px;
}

.dsh-swarm-chip-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}

.dsh-swarm-chip-btn.is-active {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 34%, var(--dsw-alias-border-l2));
  color: var(--dsw-alias-state-business-primary);
  font-weight: 600;
}

.dsh-swarm-filter-tools {
  display: flex;
  align-items: center;
  gap: 6px;
}

.dsh-swarm-feed {
  flex: 1 1 0;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: none;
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
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-card-fill);
  border: 1px solid var(--dsw-alias-border-l2);
}

.dsh-swarm-post.is-done {
  border-left: 3px solid var(--dsw-alias-state-success-primary);
}

.dsh-swarm-post.is-stall {
  border-left: 3px solid var(--dsw-alias-state-warn-primary);
}

.dsh-swarm-post.is-error {
  border-left: 3px solid var(--dsw-alias-state-error-primary);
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
  border-radius: 9999px;
  flex: none;
}

.dsh-swarm-post-author {
  font-family: var(--dsw-font-markdown-code-font-family);
  font-size: var(--dsw-font-xxs-12-font-size);
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}

.dsh-swarm-post-seq {
  font-family: var(--dsw-font-markdown-code-font-family);
  font-size: var(--dsw-font-xxxs-11-font-size);
  color: var(--dsw-alias-label-tertiary);
}

.dsh-swarm-post-time {
  font: var(--dsw-font-xxxs-11);
  color: var(--dsw-alias-label-tertiary);
  font-variant-numeric: tabular-nums;
  flex: none;
}

.dsh-swarm-post-body {
  font: var(--dsw-font-markdown-base);
  font-size: var(--dsw-font-xxs-12-font-size);
  line-height: 1.52;
  color: var(--dsw-alias-label-primary);
  white-space: pre-wrap;
  word-break: break-word;
}

.dsh-swarm-mention-chip {
  display: inline-block;
  padding: 0 5px;
  margin: 0 1px;
  border-radius: var(--dsw-radius-xs);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
  color: var(--dsw-alias-state-business-primary);
  font-family: var(--dsw-font-markdown-code-font-family);
  font-size: var(--dsw-font-xxxs-11-font-size);
  font-weight: 500;
}

.dsh-swarm-mention-chip.is-clickable {
  cursor: pointer;
}

.dsh-swarm-tag-pill {
  display: inline-block;
  padding: 0 6px;
  margin: 0 2px;
  border-radius: 9999px;
  font: var(--dsw-font-xxxs-strong-11);
  font-weight: 600;
}

.dsh-swarm-tag-pill.is-done {
  background: var(--dsw-alias-state-success-tertiary);
  color: var(--dsw-alias-state-success-primary);
}

.dsh-swarm-tag-pill.is-stall {
  background: var(--dsw-alias-state-warn-tertiary);
  color: var(--dsw-alias-state-warn-label);
}

.dsh-swarm-tag-pill.is-error {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent);
  color: var(--dsw-alias-state-error-primary);
}

.dsh-swarm-post-shots {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 2px;
}

.dsh-swarm-post-shot-btn {
  padding: 0;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm);
  overflow: hidden;
  background: var(--dsw-alias-bg-layer-2);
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
  border-top: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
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
  border-radius: var(--dsw-radius-xs);
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-markdown-code-font-family);
  font-size: var(--dsw-font-xxxs-11-font-size);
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
  border-radius: var(--dsw-radius-sm);
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font: var(--dsw-font-xxs-12);
  outline: none;
}

.dsh-swarm-textarea:focus {
  border-color: var(--dsw-alias-state-business-primary);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary) 16%, transparent);
}

/* Lightbox Modal */
.dsh-swarm-lightbox {
  position: fixed;
  inset: 0;
  z-index: 2147482000;
  background: var(--dsw-alias-bg-mask-photo);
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
  border-radius: var(--dsw-radius-md);
  box-shadow: 0 20px 60px var(--dsw-alias-bg-mask-3);
  background: var(--dsw-alias-bg-presentation-stage);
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
  border-radius: var(--dsw-radius-md);
  background: color-mix(in srgb, var(--dsw-alias-hovercard-bg) 92%, transparent);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-hovercard-label-primary) 14%, transparent);
  color: var(--dsw-alias-hovercard-label-primary);
  font: var(--dsw-font-xxs-12);
}

.dsh-swarm-lightbox-meta {
  min-width: 0;
  flex: 1 1 auto;
}

.dsh-swarm-lightbox-author {
  font-weight: 600;
}

.dsh-swarm-lightbox-caption {
  color: var(--dsw-alias-hovercard-label-secondary);
  font: var(--dsw-font-xxs-12);
  margin-top: 2px;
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
  min-height: 24px;
  min-width: 0;
  color: var(--dsw-alias-label-tertiary);
  font: var(--dsw-font-xs-13);
  transition: color 100ms ease;
}

.dsh-swarm-tool-row.is-expandable {
  cursor: pointer;
}

.dsh-swarm-tool-row.is-expandable:hover {
  color: var(--dsw-alias-label-secondary);
}

.dsh-swarm-tool-leading {
  position: relative;
  flex: none;
  width: 16px;
  height: 16px;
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
  border-radius: 9999px;
  margin: 0 8px;
  background: var(--dsw-alias-label-caption);
}

.dsh-swarm-tool-summary {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-swarm-tool-summary.is-error {
  color: var(--dsw-alias-state-error-primary);
}

.dsh-swarm-tool-summary.is-stopped {
  color: var(--dsw-alias-state-warn-label);
}

.dsh-swarm-tool-summary.is-running {
  color: var(--dsw-alias-label-secondary);
}

.dsh-swarm-tool-card {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  column-gap: 14px;
  margin: 4px 0 4px 4px;
  border: 0.5px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-lg);
  background: var(--dsw-alias-markdown-code-block);
  font-family: var(--dsw-font-markdown-code-font-family);
  font-size: var(--dsw-font-xxs-12-font-size);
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
  border-top: 0.5px solid var(--dsw-alias-border-l2);
}

.dsh-swarm-tool-label {
  color: var(--dsw-alias-label-caption);
  user-select: none;
}

.dsh-swarm-tool-text {
  min-width: 0;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--dsw-alias-label-secondary);
}

.dsh-swarm-tool-text.is-error {
  color: var(--dsw-alias-state-error-primary);
}

/* Pixel-Art Bee Sprites */
.dsh-swarm-empty-bee {
  display: grid;
  place-items: center;
  padding: 10px 14px;
  border-radius: var(--dsw-radius-md);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, var(--dsw-alias-bg-layer-2));
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 26%, var(--dsw-alias-border-l2));
}

.dsh-swarm-member-bee {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.dsh-swarm-beebox {
  position: relative;
  display: inline-block;
  flex: none;
  line-height: 0;
}

.dsh-swarm-beewrap {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  transition: transform 200ms ease;
}

.dsh-swarm-bee-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  shape-rendering: crispEdges;
}

.dsh-swarm-bee-svg.is-frame-1 {
  opacity: 0;
}

.dsh-swarm-bee-gsh {
  position: absolute;
  left: 32%;
  right: 26%;
  bottom: 0;
  height: 2px;
  border-radius: 9999px;
  background: var(--dsw-alias-bg-mask-2);
  pointer-events: none;
}

.dsh-swarm-beebox.is-sm .dsh-swarm-bee-gsh {
  display: none;
}

@keyframes dsh-swarm-bee-flap {
  0% { opacity: 0; }
  50% { opacity: 1; }
  100% { opacity: 0; }
}

@keyframes dsh-swarm-bee-bob {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-2px); }
}

.dsh-swarm-beebox.is-working:not(.is-landed) .dsh-swarm-beewrap {
  animation: dsh-swarm-bee-bob 1.1s ease-in-out infinite;
}

.dsh-swarm-beebox.is-working:not(.is-landed) .dsh-swarm-bee-svg.is-frame-1 {
  animation: dsh-swarm-bee-flap 200ms steps(1, end) infinite;
}

.dsh-swarm-beebox.is-waiting:not(.is-landed) .dsh-swarm-beewrap,
.dsh-swarm-beebox.is-stopped:not(.is-landed) .dsh-swarm-beewrap {
  transform: rotate(-8deg);
}

.dsh-swarm-beebox.is-killed {
  opacity: 0.4;
  filter: grayscale(1);
}

.dsh-swarm-author-badge {
  width: 22px;
  height: 18px;
  border-radius: 9999px;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--dsw-alias-bg-layer-3);
  border: 1px solid var(--dsw-alias-border-l2);
  color: var(--dsw-alias-label-secondary);
}

.dsh-swarm-author-badge.is-user {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
  color: var(--dsw-alias-state-business-primary);
}

/* Relationship Graph View (Hive Map + Mention Graph + Replay Bar) */
.dsh-swarm-graph-pane {
  gap: 10px;
}

.dsh-swarm-graph-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.dsh-swarm-graph-modes,
.dsh-swarm-graph-tools {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

/* Hive Map */
.dsh-swarm-hive-wrap {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.dsh-swarm-hive-viewport {
  width: 100%;
  overflow: hidden;
  border-radius: var(--dsw-radius-md);
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-card-fill);
  padding: 6px 4px;
}

.dsh-swarm-hive-viewport.is-zoomed {
  overflow: auto;
}

.dsh-swarm-hive-stage {
  position: relative;
  margin: 0 auto;
}

.dsh-swarm-hive-svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.dsh-swarm-hive-cell {
  fill: var(--dsw-alias-bg-layer-1);
  stroke: var(--dsw-alias-border-l2);
  stroke-width: 1;
  cursor: pointer;
  transition: fill 140ms ease, stroke 140ms ease;
}

.dsh-swarm-hive-cell:hover {
  fill: var(--dsw-alias-interactive-bg-hover);
}

.dsh-swarm-hive-cell.is-full {
  fill: color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, var(--dsw-alias-bg-layer-1));
}

.dsh-swarm-hive-cell.is-busy {
  fill: color-mix(in srgb, var(--dsw-alias-state-business-primary) 16%, var(--dsw-alias-bg-layer-1));
}

.dsh-swarm-hive-cell.is-warn {
  fill: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 22%, var(--dsw-alias-bg-layer-1));
}

.dsh-swarm-hive-cell.is-bad {
  fill: color-mix(in srgb, var(--dsw-alias-state-error-primary) 20%, var(--dsw-alias-bg-layer-1));
}

.dsh-swarm-hive-cell.is-selected {
  fill: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, var(--dsw-alias-bg-layer-1));
}

.dsh-swarm-hive-prog {
  fill: none;
  stroke: var(--dsw-alias-state-success-primary);
  stroke-width: 2.4;
  stroke-linecap: round;
  stroke-linejoin: round;
  pointer-events: none;
}

.dsh-swarm-hive-selring {
  fill: none;
  stroke: var(--dsw-alias-state-business-primary);
  stroke-width: 2.2;
  stroke-linejoin: round;
  pointer-events: none;
}

.dsh-swarm-hive-title {
  fill: var(--dsw-alias-label-primary);
  font: var(--dsw-font-xxxs-strong-11);
  font-weight: 600;
  text-anchor: middle;
  pointer-events: none;
}

.dsh-swarm-hive-sub {
  fill: var(--dsw-alias-label-tertiary);
  font: var(--dsw-font-xxxs-11);
  font-variant-numeric: tabular-nums;
  text-anchor: middle;
  pointer-events: none;
}

.dsh-swarm-hive-link {
  fill: none;
  pointer-events: none;
}

.dsh-swarm-hive-link.is-wait {
  stroke: var(--dsw-alias-state-warn-primary);
  stroke-width: 1.6;
  stroke-dasharray: 4 4;
  opacity: 0.72;
  animation: dsh-swarm-hive-march 1s linear infinite;
}

.dsh-swarm-hive-link.is-beam {
  stroke: var(--dsw-alias-state-business-primary);
  stroke-width: 1.6;
  stroke-linecap: round;
  opacity: 0.75;
}

.dsh-swarm-hive-beam-dot {
  fill: var(--dsw-alias-state-business-primary);
  pointer-events: none;
}

.dsh-swarm-hive-arrow {
  fill: var(--dsw-alias-state-warn-primary);
  opacity: 0.75;
  pointer-events: none;
}

@keyframes dsh-swarm-hive-march {
  to { stroke-dashoffset: -8; }
}

.dsh-swarm-hive-bees {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.dsh-swarm-hive-bee {
  position: absolute;
  left: 0;
  top: 0;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 420ms cubic-bezier(0.3, 0.7, 0.2, 1), opacity 220ms ease;
}

.dsh-swarm-hive-bee.is-unborn {
  opacity: 0;
  pointer-events: none;
}

.dsh-swarm-hive-bee.is-retired {
  opacity: 0.36;
}

.dsh-swarm-hive-dot {
  position: absolute;
  right: -2px;
  top: -2px;
  width: 8px;
  height: 8px;
  border-radius: 9999px;
  border: 2px solid var(--dsw-alias-card-fill);
  display: none;
}

.dsh-swarm-hive-dot.is-wait,
.dsh-swarm-hive-dot.is-needs {
  display: block;
  background: var(--dsw-alias-state-warn-primary);
}

.dsh-swarm-hive-dot.is-issue {
  display: block;
  background: var(--dsw-alias-state-error-primary);
}

.dsh-swarm-hive-dot.is-done {
  display: block;
  background: var(--dsw-alias-state-success-primary);
}

.dsh-swarm-hive-nm {
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  margin-top: 2px;
  max-width: 60px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font: var(--dsw-font-xxxs-11);
  color: var(--dsw-alias-label-secondary);
  display: none;
}

.dsh-swarm-hive-bees.is-names .dsh-swarm-hive-bee .dsh-swarm-hive-nm {
  display: block;
}

.dsh-swarm-graph-legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
  font: var(--dsw-font-xxxs-11);
  color: var(--dsw-alias-label-tertiary);
}

.dsh-swarm-graph-legend span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}

.dsh-swarm-leg-line {
  display: inline-block;
  width: 16px;
  height: 0;
  border-top: 2px solid var(--dsw-alias-state-business-primary);
}

.dsh-swarm-leg-line.is-done {
  border-top-color: var(--dsw-alias-state-success-primary);
}

.dsh-swarm-leg-line.is-wait {
  border-top-style: dashed;
  border-top-color: var(--dsw-alias-state-warn-primary);
}

.dsh-swarm-hive-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-card-fill);
  border: 1px solid var(--dsw-alias-border-l2);
}

.dsh-swarm-hive-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

/* Mention Relationship Graph */
.dsh-swarm-mention-wrap {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.dsh-swarm-mention-svg {
  width: 100%;
  display: block;
  border-radius: var(--dsw-radius-md);
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-card-fill);
  overflow: visible;
}

.dsh-swarm-g-edge {
  fill: none;
  stroke: var(--dsw-alias-border-l3);
  transition: opacity 150ms ease, stroke 150ms ease;
}

.dsh-swarm-g-edge.is-via-all {
  stroke-dasharray: 4 4;
  opacity: 0.72;
}

.dsh-swarm-g-edge.is-past {
  opacity: 0.28;
}

.dsh-swarm-g-edge.is-dim {
  opacity: 0.2;
}

.dsh-swarm-g-edge.is-cur {
  stroke: var(--dsw-alias-state-business-primary);
  opacity: 1;
}

.dsh-swarm-g-arrowhead {
  fill: var(--dsw-alias-label-tertiary);
}

.dsh-swarm-g-count {
  fill: var(--dsw-alias-label-secondary);
  font: var(--dsw-font-xxxs-strong-11);
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}

.dsh-swarm-g-msg-dot {
  fill: var(--dsw-alias-state-business-primary);
  pointer-events: none;
}

.dsh-swarm-g-node {
  cursor: pointer;
  transition: opacity 150ms ease;
}

.dsh-swarm-g-node.is-inactive {
  opacity: 0.35;
}

.dsh-swarm-g-node.is-killed {
  opacity: 0.45;
}

.dsh-swarm-g-node-box {
  fill: var(--dsw-alias-bg-layer-1);
  stroke: var(--dsw-alias-border-l2);
  stroke-width: 1.2;
}

.dsh-swarm-g-node:hover .dsh-swarm-g-node-box,
.dsh-swarm-g-node.is-focused .dsh-swarm-g-node-box,
.dsh-swarm-g-node.is-hot .dsh-swarm-g-node-box {
  stroke: var(--dsw-alias-state-business-primary);
  stroke-width: 1.8;
}

.dsh-swarm-g-ring {
  fill: none;
  stroke: var(--dsw-alias-state-warn-primary);
  stroke-width: 1.4;
  stroke-dasharray: 3 3;
}

.dsh-swarm-g-status {
  fill: var(--dsw-alias-state-idle-primary);
}

.dsh-swarm-g-status.is-working {
  fill: var(--dsw-alias-state-success-primary);
}

.dsh-swarm-g-status.is-waiting {
  fill: var(--dsw-alias-state-warn-primary);
}

.dsh-swarm-g-status.is-killed {
  fill: var(--dsw-alias-state-error-primary);
}

.dsh-swarm-g-label {
  fill: var(--dsw-alias-label-primary);
  font: var(--dsw-font-xxs-strong-12);
}

.dsh-swarm-g-bcast rect {
  fill: var(--dsw-alias-state-business-primary);
}

.dsh-swarm-g-bcast text {
  fill: var(--dsw-alias-label-on-color);
  font: var(--dsw-font-xxxs-strong-11);
}

/* Shared Graph Replay Bar */
.dsh-swarm-replay {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-card-fill);
  border: 1px solid var(--dsw-alias-border-l2);
}

.dsh-swarm-replay-controls {
  display: flex;
  align-items: center;
  gap: 5px;
}

.dsh-swarm-replay-slider {
  flex: 1 1 auto;
  min-width: 60px;
  accent-color: var(--dsw-alias-state-business-primary);
  cursor: pointer;
}

.dsh-swarm-replay-meta {
  font: var(--dsw-font-xxxs-11);
  color: var(--dsw-alias-label-tertiary);
  font-variant-numeric: tabular-nums;
}

.dsh-swarm-replay-caption {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 8px;
  border-top: 1px solid var(--dsw-alias-border-l1);
}

@media (prefers-reduced-motion: reduce) {
  .dsh-swarm-beebox.is-working:not(.is-landed) .dsh-swarm-beewrap,
  .dsh-swarm-beebox.is-working:not(.is-landed) .dsh-swarm-bee-svg.is-frame-1,
  .dsh-swarm-hive-link.is-wait,
  .dsh-swarm-hive-bee {
    animation: none;
    transition: none;
  }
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
