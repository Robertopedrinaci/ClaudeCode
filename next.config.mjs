/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["pdfkit", "better-sqlite3", "cheerio"],
};
export default nextConfig;
