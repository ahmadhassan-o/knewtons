import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Permanent redirects for the branch-shell People → Students/Staff
  // refactor. Keeps old bookmarks and any external links working.
  async redirects() {
    return [
      {
        source: "/b/:branchId/people",
        destination: "/b/:branchId/students",
        permanent: true,
      },
      {
        source: "/b/:branchId/people/inquiries",
        destination: "/b/:branchId/students/inquiries",
        permanent: true,
      },
      {
        source: "/b/:branchId/people/students/:rest*",
        destination: "/b/:branchId/students/:rest*",
        permanent: true,
      },
      {
        source: "/b/:branchId/people/staff/:rest*",
        destination: "/b/:branchId/staff/:rest*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
