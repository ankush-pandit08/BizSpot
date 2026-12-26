import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, MapPinCheck, ShieldCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "About",
  description:
    "Learn how BizSpot compares areas across India and what goes into a location score.",
};

const steps = [
  {
    title: "Choose what to open",
    detail:
      "Pick a café, pharmacy, or grocery store. You can also describe your idea and review the suggested search details.",
  },
  {
    title: "Choose where to look",
    detail:
      "Search for a place in India, choose a point on the map, or use your current location with permission.",
  },
  {
    title: "Compare areas and plan a visit",
    detail:
      "Run the analysis, open an area from the shortlist, and look at the nearby places and source date behind its score.",
  },
];

const factors = [
  {
    label: "Places that may bring customers",
    weight: "45%",
    detail:
      "The business type determines what counts. Cafés use campuses and offices, pharmacies use healthcare facilities, and grocery stores use schools and campuses.",
  },
  {
    label: "Similar businesses",
    weight: "30%",
    detail:
      "The model uses two mapped competitors as a baseline for local activity. This factor scores lower as the count moves away from two.",
  },
  {
    label: "Public transit",
    weight: "15%",
    detail:
      "Nearby mapped bus and rail stops contribute to the score, up to three stops.",
  },
  {
    label: "Rent affordability",
    weight: "10% reserved",
    detail:
      "BizSpot leaves rent out of today’s scores while verified local rent data is unavailable.",
  },
];

export default function About() {
  return (
    <main id="main" className="shell about-page">
      <header className="about-hero">
        <h1>About BizSpot</h1>
        <p>
          BizSpot helps you compare areas across India for a café, pharmacy, or
          grocery store and build a shortlist of places to visit.
        </p>
        <Link href="/#business-types" className="button">
          Choose a business <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </header>

      <section className="about-section" aria-labelledby="about-steps">
        <h2 id="about-steps">How it works</h2>
        <ol className="steps about-steps">
          {steps.map(({ title, detail }, index) => (
            <li key={title}>
              <article>
                <span aria-hidden="true">{index + 1}</span>
                <div>
                  <h3>{title}</h3>
                  <p>{detail}</p>
                </div>
              </article>
            </li>
          ))}
        </ol>
      </section>

      <section className="about-section" aria-labelledby="about-ranking">
        <h2 id="about-ranking">How locations are ranked</h2>
        <p className="about-section-intro">
          BizSpot divides your search into small map areas. For each area, it
          checks mapped places within 600 metres of the centre in a straight
          line. Areas with enough recent evidence get a score from 0 to 100
          using the factors with available map records.
        </p>
        <div className="about-ranking-grid">
          <dl className="about-factors">
            {factors.map(({ label, weight, detail }) => (
              <div key={label}>
                <dt>
                  <span>{label}</span>
                  <span className="about-weight">{weight}</span>
                </dt>
                <dd>{detail}</dd>
              </div>
            ))}
          </dl>
          <div className="about-notes">
            <section aria-labelledby="about-unranked">
              <ShieldCheck size={23} aria-hidden="true" />
              <h3 id="about-unranked">Why some areas stay unranked</h3>
              <p>
                To get a score, the map data must be at most seven days old,
                cover the full area around the centre, and show at least one
                place that could bring customers and one similar business. The
                available factors must also cover at least 70% of the scoring
                weights.
              </p>
              <p>
                An area may still be worth a visit when the map has gaps.
                Results show the OpenStreetMap source, date, and coverage so you
                can see what the score is based on.
              </p>
            </section>
            <section aria-labelledby="about-visit">
              <MapPinCheck size={23} aria-hidden="true" />
              <h3 id="about-visit">What to check in person</h3>
              <p>
                Use the shortlist to plan visits. Check foot traffic at
                different times, confirm which businesses are open, and ask
                about rent. Save what you find in an On-Site Check.
              </p>
            </section>
          </div>
        </div>
      </section>
    </main>
  );
}
