/**
 * Logic Map
 *
 * The spine with rule arcs and tags, plus "Try an answer": pick answers for the questions rules read and see the path
 * `evaluateForm` takes (the same evaluator as the site and the server).
 */

/**
 * External Dependencies
 */
import { type ReactElement, useMemo, useRef, useState } from 'react';

/**
 * Internal Dependencies
 */
import { evaluateForm } from '@emforms/schema/client';
import type { AnswerValue, FormDefinition } from '@emforms/schema';
import { SpineChip } from '@/admin/components';
import { t } from '@/admin/lib/i18n';
import { buildSpine, labelText, spineNumbers } from '@/admin/lib/spine';
import { questionOption } from '../../../question-label';
import { idsInLogic } from '../../build/outline';
import { MapArcs, mapArcs } from './arcs';
import { SampleInput } from './sample-input';

export { scaleRange } from './sample-input';

/**
 * Logic Map Props
 */
export interface LogicMapProps {
  /**
   * The draft.
   */
  def: FormDefinition;
}

/** Renders the map and the path tester. */
export function LogicMap({ def }: LogicMapProps): ReactElement {
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({});
  const spine = useMemo(() => buildSpine(def.fields), [def.fields]);
  const numbers = useMemo(() => spineNumbers(def.fields), [def.fields]);
  const list = useRef<HTMLOListElement>(null);
  const sources = useMemo(() => {
    const used = new Set<string>();
    JSON.stringify(def.logic, (k, v) => {
      if (k === 'field' && typeof v === 'string') used.add(v);
      return v;
    });
    return def.fields.filter((f) => used.has(f.id));
  }, [def]);
  const touched = idsInLogic(def.logic);
  const arcs = useMemo(() => mapArcs(def.logic, def.endings[0]?.id ?? null), [def.logic, def.endings]);
  const state = useMemo(() => {
    try {
      return evaluateForm({ definition: def, answers });
    } catch {
      return null;
    }
  }, [def, answers]);
  const pathNums = spine
    .filter((s) => s.number && s.number !== 'H' && state?.visible.has(s.field.id))
    .map((s) => s.number);
  const endingIndex = state?.ending ? def.endings.findIndex((e) => e.id === state.ending) : 0;
  const testing = Object.keys(answers).length > 0;
  /** "R1 R3" for rules that mention a question or ending. */
  const ruleTags = (id: string) =>
    def.logic.flatMap((r, i) => (JSON.stringify(r).includes(`"${id}"`) ? [`R${i + 1}`] : [])).join(' ');
  return (
    <section
      className="emf-admin-pane emf-admin-logicmap"
      aria-labelledby="emf-map-h"
      data-testing={testing || undefined}
    >
      <header className="emf-admin-pane__head">
        <h2 id="emf-map-h" className="emf-admin-pane__title">
          {t('logic.map')}
        </h2>
      </header>
      <div className="emf-admin-pane__body emf-admin-stack">
        {sources.length ? (
          <fieldset className="emf-admin-fieldset emf-admin-stack-sm">
            <legend className="emf-admin-label">{t('logic.try')}</legend>
            {sources.map((f) => (
              <div key={f.id} className="emf-admin-field">
                <span className="emf-admin-help">{questionOption(f, numbers)}</span>
                <SampleInput
                  field={f}
                  label={questionOption(f, numbers)}
                  value={answers[f.id]}
                  onChange={(v) =>
                    setAnswers((prev) => {
                      const next = { ...prev };
                      if (v === undefined) delete next[f.id];
                      else next[f.id] = v;
                      return next;
                    })
                  }
                />
              </div>
            ))}
            <p role="status" className="emf-admin-path" data-testid="emforms-logic-path">
              {t('logic.path', { list: pathNums.join(', '), ending: `E${Math.max(endingIndex, 0) + 1}` })}
            </p>
          </fieldset>
        ) : (
          <p className="emf-admin-muted">{t('logic.map.desc')}</p>
        )}
        <div className="emf-admin-mapwrap" data-arcs={arcs.length ? true : undefined}>
          <ol ref={list} className="emf-admin-maplist">
            {spine.map((s) =>
              s.field.type === 'core/page_break' ? (
                <li key={s.field.id} className="emf-admin-maplist__break">
                  {t('outline.page', { n: s.page })}
                </li>
              ) : (
                <li
                  key={s.field.id}
                  className="emf-admin-maplist__row"
                  data-map-id={s.field.id}
                  data-on-path={state?.visible.has(s.field.id) || undefined}
                  data-logic={touched.has(s.field.id) || undefined}
                >
                  <SpineChip label={s.number ?? ''} kind={touched.has(s.field.id) ? 'selected' : 'question'} />
                  <span className="emf-admin-maplist__label">
                    {labelText(s.field.label, numbers) || t('outline.untitled')}
                  </span>
                  {touched.has(s.field.id) ? (
                    <span className="emf-admin-maplist__tag">{ruleTags(s.field.id)}</span>
                  ) : null}
                </li>
              ),
            )}
            {def.endings.map((e, i) => (
              <li
                key={e.id}
                className="emf-admin-maplist__row emf-admin-maplist__row--ending"
                data-map-id={e.id}
                data-on-path={
                  (testing && state?.ending === e.id) || (testing && !state?.ending && i === 0) || undefined
                }
                data-logic={touched.has(e.id) || undefined}
              >
                <SpineChip label={`E${i + 1}`} kind="ending" />
                <span className="emf-admin-maplist__label">{labelText(e.title, numbers)}</span>
                {touched.has(e.id) ? <span className="emf-admin-maplist__tag">{ruleTags(e.id)}</span> : null}
              </li>
            ))}
          </ol>
          {/* after the list: its ref must be set before the arcs measure it */}
          <MapArcs arcs={arcs} list={list} />
          {/* after the list: its ref must be set before the arcs measure it */}
        </div>
      </div>
    </section>
  );
}

export default LogicMap;
