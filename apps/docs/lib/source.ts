import { docs } from "@/.source/server";
import { loader } from "fumadocs-core/source";
import { lucideIconsPlugin } from "fumadocs-core/source/lucide-icons";

/* baseUrl is '/' because Next's basePath ('/docs') is auto-prepended to every
   Link/href. Setting it to '/docs' here would double up to '/docs/docs/...'. */
export const source = loader({
  baseUrl: "/",
  source: docs.toFumadocsSource(),
  plugins: [lucideIconsPlugin()],
});
