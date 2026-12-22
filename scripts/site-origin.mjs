const productionOrigin = 'https://examwhen.info';

export function siteOrigin(value, required = false) {
  if (!value && !required) return '';
  if (value !== productionOrigin && value !== productionOrigin+'/') {
    throw Error('Set SITE_URL to '+productionOrigin+' for the production build.');
  }
  return productionOrigin;
}

export function buildTarget(env, production = false) {
  const workersBuild = env.WORKERS_CI === '1';
  if (workersBuild && !env.WORKERS_CI_BRANCH) throw Error('Workers Builds did not provide WORKERS_CI_BRANCH.');
  const preview = workersBuild && env.WORKERS_CI_BRANCH !== 'main';
  return {site:preview ? '' : siteOrigin(env.SITE_URL,production || workersBuild),preview};
}
