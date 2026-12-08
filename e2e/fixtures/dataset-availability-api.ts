import { createServer } from "node:http";
import catalog from "../../test/fixtures/jsonld-catalog-on007753.json";
import landing from "../../test/fixtures/jsonld-landing-on007753.json";
import metadata from "../../test/fixtures/jsonld-metadata-on007753.json";
import availability from "../../test/fixtures/partial-dataset-availability.json";

const { dataset_id: id, latest: version } = landing;
const dataset = {
  ...catalog,
  id,
  latest_version: version,
  participants: catalog.subject_count,
  availability,
};

const responses: Record<string, unknown> = {
  [`/datasets/${id}`]: { dataset },
  "/datasets": { datasets: [dataset], count: 1, total_count: 1, limit: 24, offset: 0 },
  "/news": { posts: [] },
  [`/${id}/`]: landing,
  [`/${id}/metadata.json`]: metadata,
  [`/${id}/${version}/`]: {
    dataset_id: id,
    version,
    path: "",
    kind: "directory",
    children: [{ kind: "file", name: "dataset_description.json", size: 420 }],
  },
};

const port = Number(process.env.AVAILABILITY_FIXTURE_PORT ?? 4402);
createServer((request, response) => {
  const { pathname } = new URL(request.url ?? "/", `http://localhost:${port}`);
  const value = Object.hasOwn(responses, pathname) ? responses[pathname] : undefined;
  response.writeHead(value === undefined ? 404 : 200, {
    "Access-Control-Allow-Origin": "*",
    "Content-Type": "application/json",
  });
  response.end(JSON.stringify(value ?? { error: "Not Found" }));
}).listen(port, "localhost", () => {
  console.log(`Availability stand-in listening on http://localhost:${port}`);
});
