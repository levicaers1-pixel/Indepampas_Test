import { auth, defineMcp } from "@lovable.dev/mcp-js";
import searchCourses from "./tools/search-courses";
import getCourseRating from "./tools/get-course-rating";
import listEpisodes from "./tools/list-episodes";

const projectRef = import.meta.env["VITE_SUPABASE_PROJECT_ID"] ?? "project-ref-unset";

export default defineMcp({
  name: "pampas-golf-hub",
  title: "PAMPAS Golf Hub",
  version: "0.1.0",
  instructions:
    "Authenticated read-only tools for the PAMPAS golf podcast site. Use `search_courses` to find golf courses in the PAMPAS database (Belgium, the Netherlands and more) with host scores, `get_course_rating` for the full review of one course, and `list_episodes` for the podcast episodes.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
    requireOAuthClientClaim: true,
  }),
  tools: [searchCourses, getCourseRating, listEpisodes],
});
