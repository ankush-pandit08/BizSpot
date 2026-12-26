import Link from "next/link";
import { PUNE_CAFE_DEMO_PATH, type Category } from "@/lib/pilot";
import {
  ArrowDown,
  ArrowRight,
  Coffee,
  Pill,
  ShieldCheck,
  ShoppingBasket,
} from "lucide-react";
import { NeighborhoodArt } from "@/components/neighborhood-art";

const featuredBusinesses = [
  {
    category: "cafe",
    label: "Cafés",
    detail: "Look near colleges, offices, and other cafés.",
    Icon: Coffee,
  },
  {
    category: "pharmacy",
    label: "Pharmacies",
    detail: "Look near clinics, hospitals, and other pharmacies.",
    Icon: Pill,
  },
  {
    category: "grocery",
    label: "Grocery stores",
    detail: "Look near schools, local shops, and other grocers.",
    Icon: ShoppingBasket,
  },
] satisfies {
  category: Category;
  label: string;
  detail: string;
  Icon: typeof Coffee;
}[];

export default function Home() {
  return (
    <>
      <main id="main">
        <section
          className="scouting-hero landing-scouting shell"
          aria-labelledby="hero-title"
        >
          <div className="scouting-copy">
            <h1 id="hero-title">Find where to open your next shop.</h1>
            <p>
              Compare areas across India for a café, pharmacy, or grocery store.
              See what’s nearby before you visit.
            </p>
            <div className="landing-actions">
              <a href="#business-types" className="button">
                Choose a business <ArrowRight size={18} aria-hidden="true" />
              </a>
              <Link
                href={PUNE_CAFE_DEMO_PATH}
                className="featured-business-guide"
              >
                <Coffee size={16} aria-hidden="true" /> Try Pune café demo
              </Link>
              <a href="#method" className="featured-business-guide">
                How it works <ArrowDown size={15} aria-hidden="true" />
              </a>
            </div>
          </div>
          <NeighborhoodArt />
        </section>
        <section
          id="business-types"
          className="shell landing-businesses"
          aria-labelledby="business-types-title"
        >
          <h2 id="business-types-title">What are you opening?</h2>
          <p>Choose one of the three businesses BizSpot supports today.</p>
          <ul className="featured-businesses" aria-label="Supported businesses">
            {featuredBusinesses.map(({ category, label, detail, Icon }) => (
              <li key={category}>
                <Link href={`/discover?category=${category}#search-setup`}>
                  <span className="featured-business-icon">
                    <Icon size={21} aria-hidden="true" />
                  </span>
                  <span>
                    <strong>{label}</strong>
                    <small>{detail}</small>
                  </span>
                  <ArrowRight size={18} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section
          id="method"
          className="method shell"
          aria-labelledby="method-title"
        >
          <h2 id="method-title">How it works</h2>
          <div className="steps">
            <article>
              <span aria-hidden="true">1</span>
              <div>
                <h3>Pick an area to search</h3>
                <p>
                  Select your business, then search for a town, use your
                  location, or pick a point on the map.
                </p>
              </div>
            </article>
            <article>
              <span aria-hidden="true">2</span>
              <div>
                <h3>Compare nearby areas</h3>
                <p>
                  Run the analysis to see nearby competitors, places that
                  attract customers, and transport links.
                </p>
              </div>
            </article>
            <article>
              <span aria-hidden="true">3</span>
              <div>
                <h3>Decide where to visit</h3>
                <p>
                  Open a result on the map to see why it scored well and what to
                  check in person.
                </p>
              </div>
            </article>
          </div>
        </section>
        <section id="data" className="shell trust landing-trust">
          <ShieldCheck size={32} aria-hidden="true" />
          <h2>See what supports each score</h2>
          <p>
            Results show where the data came from, how recent it is, and what it
            covers. Areas with too little recent data stay unranked.{" "}
            <Link href="/about#about-ranking">
              See how locations are ranked
            </Link>
          </p>
        </section>
      </main>
      <footer className="landing-footer">
        <div className="shell footer-inner">
          <div>
            <h2>Ready to explore a location?</h2>
            <p>Start with a café, pharmacy, or grocery store.</p>
          </div>
          <Link href="#business-types" className="button">
            Choose a business <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </footer>
    </>
  );
}
