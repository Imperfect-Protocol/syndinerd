"use client";

interface Props {
  credits: number;
  day: number;
  population: number;
  employed: number;
  onCentre: () => void;
}

export default function Navbar({ credits, day, population, employed, onCentre }: Props) {
  return (
    <nav className="navbar">
      <div className="brand">
        SyndiNERD <span>◆</span> Artificial God
      </div>
      <div className="stats">
        <button type="button" className="nav-btn" onClick={onCentre} title="Centre the map">
          ⌖ Centre
        </button>
        <div className="stat-chip" title="People employed / total population">
          <span className="label">Pop</span>
          <span className="value">{employed} / {population}</span>
        </div>
        <div className="stat-chip" title="Day">
          <span className="label">Day</span>
          <span className="value">{day}</span>
        </div>
        <div className="stat-chip credits" title="Treasury">
          <span className="label">Credits</span>
          <span className="value">{credits.toLocaleString("en-US")}</span>
        </div>
      </div>
    </nav>
  );
}
