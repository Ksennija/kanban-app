import Card from "../components/Card/Card";
import PageHeader from "../components/PageHeader/PageHeader";

// The first page behind the sign in. Replace it with the app's own first page.
export default function HomePage() {
  return (
    <div>
      <PageHeader title="Home" subtitle="You are signed in." />
      <Card title="Start here">
        <p>
          This page is only shown to a signed-in user. Replace it with your
          first page, and add more pages next to it in <code>src/pages</code>.
        </p>
      </Card>
    </div>
  );
}
