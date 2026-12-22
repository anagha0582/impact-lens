import type { AnalyzeResponse } from "../types";
import Validation from "../Validation";

type Props = {
  data: AnalyzeResponse;
};

export default function DataQualityPanel({ data }: Props) {
  const { rows_read, rows_valid, rows_excluded, affected_children } = data.file;
  const issueCount = data.validation.issues.length;

  return (
    <section className="quality-panel">
      <div className="quality-summary">
        <h3>Data quality and limitations</h3>
        <p>
          {rows_excluded > 0
            ? `${rows_excluded} of ${rows_read} rows were excluded before findings were calculated. ${rows_valid} rows remain in use.`
            : `All ${rows_valid} rows passed validation and are used in the findings.`}
          {affected_children > 0 ? ` About ${affected_children} children are touched by excluded rows.` : ""}
        </p>
        <dl className="quality-stats">
          <div>
            <dt>Rows read</dt>
            <dd>{rows_read}</dd>
          </div>
          <div>
            <dt>Used</dt>
            <dd>{rows_valid}</dd>
          </div>
          <div>
            <dt>Excluded</dt>
            <dd>{rows_excluded}</dd>
          </div>
          <div>
            <dt>Issues logged</dt>
            <dd>{issueCount}</dd>
          </div>
        </dl>
      </div>
      <details className="quality-details">
        <summary>Open detailed validation results</summary>
        <Validation data={data} />
      </details>
    </section>
  );
}
