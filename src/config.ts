import siteData from './data/site.json';

export const SITE = siteData.site;
export const GISCUS = siteData.giscus;
export const FEEDBACK = siteData.feedback ?? {
  githubRepo: 'QIU-RONG/Comment',
  web3formsKey: '',
  formspreeEndpoint: '',
};
