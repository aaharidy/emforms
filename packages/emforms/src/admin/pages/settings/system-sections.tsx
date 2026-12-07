/**
 * Add-ons and System Health sections.
 */

/**
 * External Dependencies
 */
import { Switch } from '@cloudflare/kumo';
import { CheckCircle, Warning } from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { QueryView } from '@/admin/components';
import { listAddons, setAddonState } from '@/admin/lib/api';
import { formatRelative } from '@/admin/lib/format';
import { ti } from '@/admin/integrations/i18n';
import { t } from '@/admin/lib/i18n';
import type { SettingsResponse } from '@/routes/admin/types';

/** A version to show: "1.2.0", or "Development build" for an unreleased 0.0.0 (V3-23). */
export function versionText(version: string): string {
  return !version || version === '0.0.0' ? t('settings.system.devBuild') : version;
}

/** Add-ons on/off (core KV copy of each add-on's state). */
export function AddonsSection(): ReactElement {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['emforms', 'addons'], queryFn: listAddons });
  const toggle = useMutation({
    mutationFn: (x: { id: string; enabled: boolean }) => setAddonState(x.id, x.enabled),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['emforms', 'addons'] }),
  });
  return (
    <QueryView query={query}>
      {(rows) =>
        rows.length ? (
          <ul className="emf-admin-list">
            {rows.map((a) => (
              <li key={a.id} className="emf-admin-list__row">
                <div>
                  <strong>{a.label ?? a.id}</strong> <span className="emf-admin-muted">{versionText(a.version)}</span>
                  {a.skipped ? (
                    <p className="emf-admin-warn-text">{t('settings.addons.skipped', { code: a.skipped })}</p>
                  ) : null}
                </div>
                <Switch
                  label={<span className="emf-admin-sr">{t('settings.addons.toggle', { id: a.id })}</span>}
                  checked={a.enabled}
                  disabled={Boolean(a.skipped) || toggle.isPending}
                  onCheckedChange={(enabled: boolean) => toggle.mutate({ id: a.id, enabled })}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="emf-admin-muted">{t('settings.addons.empty')}</p>
        )
      }
    </QueryView>
  );
}

/** Add-ons, then the AI tools line (moved here from Integrations, I3). */
export function AddonsWithTools(): ReactElement {
  return (
    <>
      <AddonsSection />
      <p className="emf-admin-help">{ti('int.mcp')}</p>
    </>
  );
}

/** One health row: what, its state, and an OK or Check badge (text, not colour alone). */
function HealthRow({ title, detail, ok }: { title: string; detail: string; ok: boolean | null }): ReactElement {
  return (
    <li className="emf-admin-list__row">
      <span className="emf-admin-stack emf-admin-stack--tight">
        <strong>{title}</strong>
        <span className="emf-admin-muted">{detail}</span>
      </span>
      {ok === null ? null : (
        <span className={`emf-admin-badge ${ok ? 'emf-admin-badge--published' : 'emf-admin-badge--warn'}`}>
          {ok ? <CheckCircle size={12} weight="fill" aria-hidden="true" /> : <Warning size={12} aria-hidden="true" />}
          {ok ? t('settings.system.okBadge') : t('settings.system.warnBadge')}
        </span>
      )}
    </li>
  );
}

/** System health: version, cron, email provider and file store, each with a status badge (ST1, ST2). */
export function SystemSection({ system }: { system: SettingsResponse['system'] }): ReactElement {
  return (
    <ul className="emf-admin-list" data-testid="emforms-system-health">
      <HealthRow title={t('settings.system.title.version')} detail={versionText(system.version)} ok={null} />
      <HealthRow
        title={t('settings.system.title.cron')}
        detail={
          system.lastTick
            ? t('settings.system.cronOk', { when: formatRelative(system.lastTick) })
            : t('settings.system.cronNever')
        }
        ok={Boolean(system.lastTick)}
      />
      <HealthRow
        title={t('settings.system.title.email')}
        detail={system.emailProvider ? t('settings.email.ok') : t('settings.system.notSet')}
        ok={system.emailProvider}
      />
      <HealthRow
        title={t('settings.system.title.files')}
        detail={system.filesDriver ?? t('settings.system.notSet')}
        ok={Boolean(system.filesDriver)}
      />
    </ul>
  );
}
