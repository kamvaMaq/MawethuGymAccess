import { useState } from "react";
import { createRoot } from "react-dom/client";
import "./landing.css";

interface MembershipPlan {
  name: string;
  price: string;
  description: string;
  featured: boolean;
}

interface LandingConfig {
  locationUrl: string;
  loginUrl: string;
  plans: MembershipPlan[];
}

const configElement = document.getElementById("landing-config");
const rootElement = document.getElementById("landing-root");

if (configElement && rootElement) {
  const config = JSON.parse(configElement.textContent ?? "{}") as LandingConfig;
  createRoot(rootElement).render(<LandingPage config={config} />);
}

function LandingPage({ config }: { config: LandingConfig }) {
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  return (
    <>
      <header className="landing-header">
        <nav className="landing-nav" aria-label="Main navigation">
          <a className="landing-brand" href="#top" onClick={closeMenu}>
            <img src="/images/logo.jpg" alt="" />
            <span>
              MAWETHU <strong>GYM</strong>
            </span>
          </a>
          <button type="button" className="theme-toggle landing-theme-toggle" data-theme-toggle aria-label="Toggle light and dark mode" title="Toggle light and dark mode">Theme</button>
          <button
            className="menu-toggle"
            type="button"
            aria-label={menuOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={menuOpen}
            aria-controls="landing-links"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <span />
            <span />
            <span />
          </button>
          <div id="landing-links" className={`landing-links${menuOpen ? " is-open" : ""}`}>
            <a href="#about" onClick={closeMenu}>About</a>
            <a href="#membership" onClick={closeMenu}>Membership</a>
            <a href="#location" onClick={closeMenu}>Location</a>
            <a className="button button-primary nav-login" href={config.loginUrl}>
              Portal sign in
            </a>
          </div>
        </nav>
      </header>

      <main>
        <section className="landing-hero" id="top">
          <div className="hero-copy">
            <p className="eyebrow"><span className="eyebrow-dot" /> YOUR LOCAL TRAINING COMMUNITY</p>
            <h1>Make strength part of <span>your everyday.</span></h1>
            <p className="hero-description">
              A welcoming space, straightforward memberships, and room to work toward your own goals.
              Start at your pace and build a routine that feels good.
            </p>
            <div className="hero-actions">
              <a className="button button-primary" href="#membership">
                Explore memberships <span aria-hidden="true">↗</span>
              </a>
              <a className="button button-secondary" href="#location">Find the gym</a>
            </div>
            <div className="hero-promise">
              <span className="promise-icon" aria-hidden="true">✓</span>
              <p><strong>Good training starts with showing up.</strong><br />We’ll help you take it from there.</p>
            </div>
          </div>
          <div className="hero-image-wrap">
            <img
              className="hero-image"
              src="/images/gym-athlete.jpg"
              alt="A member training at Mawethu Gym"
              fetchPriority="high"
            />
            <div className="image-caption">
              <span>MAWETHU GYM</span>
              <span>TRAINING, YOUR WAY</span>
            </div>
          </div>
        </section>

        <section className="about-section" id="about">
          <div className="section-heading">
            <p className="eyebrow">A PLACE TO GET STRONGER</p>
            <h2>Show up for yourself.</h2>
            <p>Make training fit your life, with a local team and a space made for progress.</p>
          </div>
          <div className="benefit-grid">
            <article className="benefit-card">
              <span className="benefit-number">01</span>
              <h3>Find your fit</h3>
              <p>Choose a membership period that works for your schedule and goals.</p>
            </article>
            <article className="benefit-card">
              <span className="benefit-number">02</span>
              <h3>Build your rhythm</h3>
              <p>Make a routine with the equipment and support you need to keep moving.</p>
            </article>
            <article className="benefit-card">
              <span className="benefit-number">03</span>
              <h3>Keep moving forward</h3>
              <p>Celebrate every visit and the progress you make along the way.</p>
            </article>
          </div>
        </section>

        <section className="membership-section" id="membership">
          <div className="section-heading">
            <p className="eyebrow">MEMBERSHIP OPTIONS</p>
            <h2>Choose your commitment.</h2>
            <p>Clear options to help you stay focused on your training.</p>
          </div>
          <div className="plan-grid">
            {config.plans.map((plan) => (
              <article className={`plan-card${plan.featured ? " plan-featured" : ""}`} key={plan.name}>
                <span className="plan-label">{plan.featured ? "POPULAR CHOICE" : "MEMBERSHIP"}</span>
                <h3>{plan.name}</h3>
                <p className="plan-price">{plan.price}</p>
                <p className="plan-description">{plan.description}</p>
                <a className="button button-card" href="#location">
                  {plan.price === "Contact us" ? "Ask at the gym" : "Get started"}
                  <span aria-hidden="true">↗</span>
                </a>
              </article>
            ))}
          </div>
          <p className="section-footnote">
            Ask the Mawethu team about annual membership and current availability.
          </p>
        </section>

        <section className="location-section" id="location">
          <div className="location-image-wrap">
            <img
              src="/images/gym-mural.jpg"
              alt="The interior of the Mawethu Gym training space"
              loading="lazy"
            />
            <span className="location-image-label">COME TRAIN WITH US</span>
          </div>
          <div className="location-copy">
            <p className="eyebrow">COME THROUGH</p>
            <h2>Your next workout starts here.</h2>
            <p>
              Visit Mawethu Gym to meet the team, see the space, and find a membership that feels
              right for you.
            </p>
            <div className="location-details">
              <div>
                <strong>Registered address</strong>
                <address>Block 1 Job Creation · Mfuleni<br />Cape Town, Western Cape, 7100 · South Africa</address>
              </div>
              <div>
                <strong>Need help?</strong>
                <a href="tel:+27813387620">081 338 7620</a>
              </div>
            </div>
            <a className="directions-card" href={config.locationUrl} target="_blank" rel="noreferrer">
              <span className="map-pin" aria-hidden="true">⌖</span>
              <span><strong>Get directions</strong><small>Open Mawethu Gym in Google Maps</small></span>
              <span className="directions-arrow" aria-hidden="true">↗</span>
            </a>
            <a className="button button-primary map-button" href={config.locationUrl} target="_blank" rel="noreferrer">
              Open map
            </a>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <a className="footer-brand" href="#top">MAWETHU GYM</a>
        <span>Train with purpose. Keep moving forward.</span>
        <a href={config.loginUrl}>Member and staff sign in</a>
      </footer>
    </>
  );
}
