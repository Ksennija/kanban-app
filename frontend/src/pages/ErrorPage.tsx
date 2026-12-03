import { Link } from "react-router-dom";
import styles from "./ErrorPage.module.scss";

type ErrorPageProps = {
  signedIn: boolean; // decides where the button leads
};

// The page for an address that does not exist, as in frontend/design/error.html. It always offers
// a way back: to the board for a signed-in user, to the sign in page for a visitor.
export default function ErrorPage({ signedIn }: ErrorPageProps) {
  return (
    <main className={styles.page}>
      <span className={styles.label}>Error 404</span>
      <h1 className={styles.title}>Page not found</h1>
      <p className={styles.text}>
        The page you are looking for does not exist or has moved.
      </p>
      <Link to={signedIn ? "/board" : "/signin"} className={styles.button}>
        {signedIn ? "Go to the board" : "Go to sign in"}
      </Link>
    </main>
  );
}
