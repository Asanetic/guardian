// src/app/mosy_utils/hiveRoutes.js

export const hiveRoutes = {
  hiveBaseRoute: '/svmt',
  main: '/svmt/devops/',      // dairy sacco graders portal   relative to your Next.js routes
  devops: '/svmt/devops', // CRM: clients/deals/revenueplan/messages/callhistory/payments/smartpaymentrequests
  auth: '/svmt/auth',
  home: '/devops/dashboard/main',
  // add more as needed
};

// <Link> / router.push add the Next basePath themselves, so strip it from hiveRoutes values
// (which include it for window.location / fetch) before handing them to those.
export const linkPath = (p = '') => p.startsWith(hiveRoutes.hiveBaseRoute) ? p.slice(hiveRoutes.hiveBaseRoute.length) || '/' : p;
