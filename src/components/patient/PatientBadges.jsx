export function StudioBadge({ studio }) {
  if (studio === "ACC") return <span className="badge badge-acc">ACC</span>;
  if (studio === "ECMO") return <span className="badge badge-ecmo">ECMO</span>;
  if (studio === "ENTRAMBI") return <span className="badge badge-both">ACC+ECMO</span>;
  return null;
}

export function StatusBadge({ status }) {
  if (status === "ricoverato") return <span className="badge badge-rec">Ricoverato</span>;
  if (status === "dimesso") return <span className="badge badge-alive">Dimesso</span>;
  if (status === "deceduto") return <span className="badge badge-dead">Deceduto</span>;
  return null;
}
