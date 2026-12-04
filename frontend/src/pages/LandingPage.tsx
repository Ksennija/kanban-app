import { Link } from "react-router-dom";
import styles from "./LandingPage.module.scss";

const FEATURES = [
  {
    icon: "↕",
    title: "Drag and drop",
    text: "Move a card within a column or to another one, and reorder the columns themselves.",
  },
  {
    icon: "☁",
    title: "Saved to your account",
    text: "Every change is saved a moment later. Sign in on another device and your board is there.",
  },
  {
    icon: "▢",
    title: "Works on your phone",
    text: "On a small screen the columns sit side by side and you swipe between them.",
  },
];

// A few columns and cards, only to show what the board looks like. Not the real board.
const PREVIEW = [
  { title: "Todo", cards: ["Plan the week", "Write the brief"] },
  { title: "In Progress", cards: ["Build the board"] },
  { title: "Done", cards: ["Create the account"] },
];

// The page at / for visitors who are not signed in, as in frontend/design/landing.html. The
// navigation bar above it (from App) brings the logo and the Sign up and Sign in links, so the
// buttons here are named differently and no two links on the page share a name. A signed-in user
// reaches the page through the logo and gets one button back to the board.
type LandingPageProps = {
  signedIn?: boolean; // a signed-in user gets a way back to the board instead of sign up and sign in
};

export default function LandingPage({ signedIn = false }: LandingPageProps) {
  return (
    <main className={styles.page}>
      <section className={styles.hero}>
        <div>
          <span className={styles.label}>A board for your tasks</span>
          <h1 className={styles.title}>Organise your work, one card at a time.</h1>
          <p className={styles.lead}>
            Plan your tasks in columns, drag them from one step to the next and always see where
            things stand. Your board is saved to your account, so it is there on every device.
          </p>
          <div className={styles.actions}>
            {signedIn ? (
              <Link to="/board" className={styles.button}>
                Go to the board
              </Link>
            ) : (
              <>
                <Link to="/signup" className={styles.button}>
                  Get started
                </Link>
                <Link to="/signin" className={`${styles.button} ${styles.ghost}`}>
                  I already have an account
                </Link>
              </>
            )}
          </div>
        </div>
        <div
          className={styles.preview}
          role="img"
          aria-label="A board with three columns: Todo, In Progress and Done, each with task cards"
        >
          {PREVIEW.map((column) => (
            <div key={column.title} className={styles.column}>
              <div className={styles.columnTitle}>{column.title}</div>
              {column.cards.map((card) => (
                <div key={card} className={styles.card}>
                  {card}
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>

      <section className={styles.features} aria-label="What you can do">
        {FEATURES.map((feature) => (
          <article key={feature.title} className={styles.feature}>
            <span className={styles.icon} aria-hidden="true">
              {feature.icon}
            </span>
            <h2 className={styles.featureTitle}>{feature.title}</h2>
            <p className={styles.featureText}>{feature.text}</p>
          </article>
        ))}
      </section>

      <section className={styles.cta}>
        <h2 className={styles.ctaTitle}>
          {signedIn ? "Your board is waiting" : "Ready to get organised?"}
        </h2>
        <p className={styles.ctaText}>
          {signedIn ? "Pick up where you left off." : "Create an account and start your first board."}
        </p>
        <Link
          to={signedIn ? "/board" : "/signup"}
          className={`${styles.button} ${styles.light}`}
        >
          {signedIn ? "Open your board" : "Create an account"}
        </Link>
      </section>
    </main>
  );
}
