import Link from "next/link";
import { INDIA_BOUNDS } from "@/lib/pilot";
import { ArrowRight, MapPinned, ShieldCheck } from "lucide-react";
import { PilotMap } from "@/components/pilot-map";
import { StartForm } from "@/components/start-form";

export default function Home() {
  return (
    <main id="main" className="landing">
      <section className="hero shell" aria-labelledby="hero-title">
        <div className="hero-copy">
          <h1 id="hero-title">Find where your business belongs.</h1>
          <p>
            Search across India. See where mapped customer anchors, competitors,
            and transit support a closer look.
          </p>
          <StartForm />
        </div>
        <div className="preview">
          <PilotMap preview bounds={INDIA_BOUNDS} label="India map preview" />
          <span className="map-caption">
            <MapPinned size={16} /> Map preview · India
          </span>
        </div>
      </section>
      <section
        id="method"
        className="method shell"
        aria-label="How BizSpot works"
      >
        <div className="steps">
          <article>
            <span aria-hidden="true">1</span>
            <div>
              <h2>Describe your business</h2>
              <p>
                Tell us what you’ll sell, who you want to serve, and where
                you’re looking.
              </p>
            </div>
          </article>
          <article>
            <span aria-hidden="true">2</span>
            <div>
              <h2>Explore the map</h2>
              <p>
                See nearby businesses, customer anchors, transit, and data gaps.
              </p>
            </div>
          </article>
          <article>
            <span aria-hidden="true">3</span>
            <div>
              <h2>Inspect the evidence</h2>
              <p>
                Open a map cell to see what supports its score before an On-Site
                Check.
              </p>
            </div>
          </article>
        </div>
        <div id="data" className="trust">
          <ShieldCheck size={35} aria-hidden="true" />
          <h2>See the evidence behind each score.</h2>
          <p>
            The pilot uses OpenStreetMap data and shows the source, date and
            coverage. When local evidence is too sparse, the area stays
            unranked.
          </p>
        </div>
      </section>
      <footer className="landing-footer">
        <div className="shell footer-inner">
          <div>
            <h2>Ready to explore a location?</h2>
            <p>Start with your own business idea.</p>
          </div>
          <Link href="/discover" className="button">
            Open dashboard <ArrowRight size={18} />
          </Link>
        </div>
      </footer>
    </main>
  );
}
