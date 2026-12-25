import { Progress } from "./ui";

/** How full a section is. */
export default function Seats({ enrolled, capacity }) {
  return (
    <div className="seat-meter" title={`${enrolled} of ${capacity} seats taken`}>
      <span className="small">{enrolled} / {capacity}</span>
      <Progress value={(enrolled / capacity) * 100} tone={enrolled >= capacity ? "danger" : "brand"} />
    </div>
  );
}
