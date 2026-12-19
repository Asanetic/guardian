// Keeps the "up to date" Yes/No of every app user correct after a release is uploaded, switched on or off, or deleted.
// With thousands of users it only looks at the few different build times people have, not at every person.
import { judgeInstalledBuild, pickLatestActiveRelease } from './appVersions';

const buildsPerUpdate = 200;

// 1 = up to date, 0 = needs an update, null = cannot tell (no version reported, or no active release to compare with).
export const upToDateFlagFor = (state) => (state === 'up_to_date' ? 1 : state === 'needs_update' ? 0 : null);

export async function refreshUpToDate(conn, siteId) {
  const [activeReleases] = await conn.execute("SELECT app_type, version, built_at, status FROM apk_releases WHERE hive_site_id = ? AND status = 'active'", [siteId]);
  const [buildRows] = await conn.execute(
    'SELECT DISTINCT app_type, installed_built_at FROM apk_app_users WHERE hive_site_id = ? AND installed_built_at IS NOT NULL', [siteId]);

  // Group the installed builds by app and by the answer they get, so each group is one update.
  const buildsByAnswer = new Map();
  for (const { app_type: appType, installed_built_at: installedBuiltAt } of buildRows) {
    const flag = upToDateFlagFor(judgeInstalledBuild(installedBuiltAt, pickLatestActiveRelease(activeReleases, appType)));
    const groupKey = `${appType}|${flag}`;
    if (!buildsByAnswer.has(groupKey)) buildsByAnswer.set(groupKey, []);
    buildsByAnswer.get(groupKey).push(installedBuiltAt);
  }

  for (const [groupKey, buildList] of buildsByAnswer) {
    const [appType, flagText] = groupKey.split('|');
    const flag = flagText === 'null' ? null : Number(flagText);
    for (let i = 0; i < buildList.length; i += buildsPerUpdate) {
      const buildChunk = buildList.slice(i, i + buildsPerUpdate);
      await conn.execute(
        `UPDATE apk_app_users SET is_up_to_date = ? WHERE hive_site_id = ? AND app_type = ? AND installed_built_at IN (${buildChunk.map(() => '?').join(',')})`,
        [flag, siteId, appType, ...buildChunk]);
    }
  }
}
