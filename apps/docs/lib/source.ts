import { docs } from "@/.source/server";
import { loader } from "fumadocs-core/source";
import { connectorIcon } from "@/components/connector-icons";

/* baseUrl is '/' because Next's basePath ('/docs') is auto-prepended to every
   Link/href. Setting it to '/docs' here would double up to '/docs/docs/...'. */
export const source = loader({
  baseUrl: "/",
  source: docs.toFumadocsSource(),
  /* Only connector pages carry an `icon:` (a brand slug), rendered as the tiled
     logo in the sidebar. Everything else has no icon, so a plain resolver. */
  icon(name) {
    return connectorIcon(name);
  },
});
