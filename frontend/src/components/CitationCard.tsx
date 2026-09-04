import { Citation } from "../types";

interface Props {
  citation: Citation;
  index: number;
}

export default function CitationCard({ citation, index }: Props) {
  return (
    <div className="citation-card">
      <div className="citation-header">
        <span className="citation-badge">Source {index}</span>
        <span className="citation-score">
          {(citation.score * 100).toFixed(0)}%
        </span>
      </div>
      <p className="citation-text">{citation.content}</p>
    </div>
  );
}
