import { mosyGetLSData } from '../MosyUtils/hiveUtils';
import saAuthConfigs from '../auth/featureConfig/saAuthConfigs';
import { hiveRoutes } from '../appConfigs/hiveRoutes';

export const sdLoginPath = `${hiveRoutes.hiveBaseRoute}/smartdevops/login`;
export const sdHomePath = `${hiveRoutes.hiveBaseRoute}/smartdevops/main`;

// UI gate only; every API still verifies the token signature
export function hasLiveSession() {
  try {
    const authToken = mosyGetLSData(`${saAuthConfigs.sessionPrefix}_authToken`);
    const payload = authToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)).exp * 1000 > Date.now();
  } catch {
    return false;
  }
}
