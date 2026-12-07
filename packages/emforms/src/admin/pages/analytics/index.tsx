/**
 * Analytics Page
 *
 * Free daily counters (views, starts, completions, completion rate) with a chart and its table twin.
 * Add-ons add answer reports through the `reportCards` slot.
 */

/**
 * External Dependencies
 */
import { useQuery } from '@tanstack/react-query';
import { ChartLine, ShieldCheck } from '@phosphor-icons/react';
import { type ReactElement, useCallback, useMemo, useState } from 'react';

/**
 * Internal Dependencies
 */
import {
  EmptyState,
  FormSwitcher,
  Page,
  PageHeader,
  PageLink,
  QueryView,
  Row,
  Section,
  Segmented,
  SelectField,
  SkeletonRows,
  Stack,
} from '@/admin/components';
import { useFormChoice, useForms, useSlotItems } from '@/admin/hooks';
import { getForm, reportSummary } from '@/admin/lib/api';
import { dayKeyToIso, formatDay, formatNumber, isoDay } from '@/admin/lib/format';
import { t } from '@/admin/lib/i18n';
import { useSearchParams, useUpdateQuery } from '@/admin/lib/router';
import { DailyChart, SERIES } from './components/daily-chart';
import { MoreReportsNote } from './components/more-reports-note';
import { noPrevious, StatTiles } from './components/stat-tiles';

/** Range options in days. */
const RANGES = ['7', '30', '90', '365'] as const;

/** Renders the `/analytics` page. */
export function AnalyticsPage(): ReactElement {
  const params = useSearchParams();
  const update = useUpdateQuery('/analytics');
  const forms = useForms();
  const formId = params.get('form');
  const range = (RANGES as readonly string[]).includes(params.get('range') ?? '')
    ? (params.get('range') as (typeof RANGES)[number])
    : '30';
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const cards = useSlotItems('reportCards');
  const pickForm = useCallback((form: string) => update({ form }), [update]);
  const stats = useFormChoice(forms.data, formId, pickForm);
  const { from, to } = useMemo(() => {
    const end = new Date();
    return { from: isoDay(new Date(end.getTime() - (Number(range) - 1) * 86_400_000)), to: isoDay(end) };
  }, [range]);
  const report = useQuery({
    queryKey: ['emforms', 'report', formId, from, to],
    queryFn: () => reportSummary(formId ?? '', from, to),
    enabled: Boolean(formId),
  });
  const form = useQuery({
    queryKey: ['emforms', 'form-meta', formId],
    queryFn: () => getForm(formId ?? ''),
    enabled: Boolean(formId) && cards.length > 0,
    staleTime: 30_000,
  });
  if (forms.data && forms.data.length === 0) {
    return (
      <EmptyState
        title={t('reports.noForms')}
        body={t('reports.noForms.body')}
        action={
          <PageLink to="/" className="emf-admin-btn-link emf-admin-btn-link--secondary">
            {t('nav.forms')}
          </PageLink>
        }
      />
    );
  }
  const month = new Date().toISOString().slice(0, 7);
  return (
    <Page testId="emforms-analytics-page">
      <PageHeader title={t('reports.title')} description={t('reports.description')}>
        <Row>
          <FormSwitcher
            forms={forms.data ?? []}
            value={formId}
            stats={stats.byId}
            onChange={(form) => update({ form }, { push: true })}
          />
          <SelectField
            label={t('reports.range')}
            value={range}
            onChange={(r) => update({ range: r === '30' ? null : r })}
            testId="emforms-report-range"
            options={RANGES.map((r) => ({ value: r, label: t(`entries.range.${r}`) }))}
          />
        </Row>
      </PageHeader>
      {!formId ? (
        <SkeletonRows rows={3} height={96} />
      ) : (
        <QueryView query={report} loading={<SkeletonRows rows={3} height={96} />}>
          {(data) => (
            <Section
              title={t('reports.section')}
              headingId="emf-visits-h"
              actions={
                <p className="emf-admin-muted">
                  {t('reports.window', {
                    from: formatDay(`${from}T12:00:00Z`),
                    to: formatDay(`${to}T12:00:00Z`),
                    days: data.days.length,
                  })}
                </p>
              }
            >
              <Stack gap="group">
                <StatTiles report={data} />
                {noPrevious(data) ? (
                  <p className="emf-admin-muted emf-admin-small" data-testid="emforms-no-previous">
                    {t('reports.delta.none', { days: data.days.length })}
                  </p>
                ) : null}
                {data.totals.completes > 0 && data.totals.starts === 0 ? (
                  <p className="emf-admin-help" data-testid="emforms-uncounted">
                    {t('reports.uncounted')}
                  </p>
                ) : null}
              </Stack>
              {data.totals.views + data.totals.starts + data.totals.completes === 0 ? (
                <EmptyState
                  icon={<ChartLine size={24} aria-hidden="true" />}
                  title={t('reports.empty.title')}
                  body={t('reports.empty.body')}
                />
              ) : (
                <div className="emf-admin-card">
                  <header className="emf-admin-card__head">
                    <h3 className="emf-admin-h3">{t('reports.chart.title')}</h3>
                    <Segmented
                      small
                      label={t('reports.chart.view')}
                      value={view}
                      onChange={setView}
                      options={[
                        { value: 'chart', label: t('reports.chart.chart') },
                        { value: 'table', label: t('reports.chart.table') },
                      ]}
                    />
                  </header>
                  <div className="emf-admin-card__body">
                    {view === 'chart' ? (
                      <DailyChart days={data.days} />
                    ) : (
                      <div className="emf-admin-table-wrap emf-admin-table-wrap--scroll">
                        <table className="emf-admin-table" data-testid="emforms-daily-table">
                          <caption className="emf-admin-sr">{t('reports.chart.title')}</caption>
                          <thead>
                            <tr>
                              <th scope="col">{t('reports.col.day')}</th>
                              {SERIES.map((s) => (
                                <th key={s.key} scope="col" className="emf-admin-num">
                                  {t(s.label)}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {[...data.days].reverse().map((d) => (
                              <tr key={d.day}>
                                <th scope="row">{formatDay(dayKeyToIso(d.day))}</th>
                                {SERIES.map((s) => (
                                  <td key={s.key} className="emf-admin-num">
                                    {formatNumber(d[s.key])}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
              <p className="emf-admin-help">
                <ShieldCheck size={14} aria-hidden="true" /> {t('reports.note')}
              </p>
            </Section>
          )}
        </QueryView>
      )}
      {cards.length === 0 && formId ? <MoreReportsNote /> : null}
      {cards.length && form.data && formId ? (
        <section className="emf-admin-stack" aria-label={t('reports.cards')} data-testid="emforms-report-cards">
          {form.data.doc.draft.fields.flatMap((f) =>
            cards
              .filter((c) => c.fieldTypes.includes(f.type))
              .map((c) => <c.component key={`${c.id}:${f.id}`} formId={formId} fieldId={f.id} month={month} />),
          )}
        </section>
      ) : null}
    </Page>
  );
}

export default AnalyticsPage;
