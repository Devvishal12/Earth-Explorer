// Shared site chrome.
//
// The header and footer markup used to be copy-pasted into every page, so any
// change to the navigation, branding or footer had to be repeated on 30+ files
// by hand. Every page now ships an empty placeholder and this module fills it
// in from one place:
//
//   <header data-site-header></header>
//   <footer data-site-footer></footer>
//
// Pages opt into a different layout with body attributes:
//   data-chrome="masthead"     -> the wide masthead used by the dashboard and
//                                  the city pages instead of the topic header
//   data-nav-topics="#atlas"    -> adds a "Topics" link to the masthead
//   data-nav-cities="places.html" -> adds a "Cities" link to the masthead
//   data-nav-globe-label="..."  -> label for the globe link in the masthead
//   data-footer="home|places|city|state" -> which footer text to use
//
// Edit this file once and every page updates.

import {isPageBlocked} from './site-blocks.js';

const currentPage = location.pathname.split('/').pop();
if (currentPage && isPageBlocked(currentPage)) location.replace('/');

const brand = '<a class="brand" href="./"><span class="brand-mark" aria-hidden="true"></span> Earth Explorer</a>';
const themeToggle = '<button class="theme-toggle" data-theme-toggle type="button" aria-label="Dark mode" aria-pressed="false"><span aria-hidden="true"></span></button>';

function topicHeader() {
  return '<div class="shell"><div class="bar">' + brand +
    '<div class="atlas-header-actions">' + themeToggle +
    '<a class="topic-globe" href="globe.html">3D Globe</a></div></div>' +
    '<nav id="earth-nav" aria-label="Earth topics"></nav></div>';
}

function mastheadHeader() {
  const body = document.body.dataset;
  const links = [];
  if (body.navTopics) links.push('<a href="' + body.navTopics + '">Topics</a>');
  if (body.navCities) links.push('<a href="' + body.navCities + '">Cities</a>');
  links.push(themeToggle);
  links.push('<a href="globe.html">' + (body.navGlobeLabel || '3D Globe') + '</a>');
  return '<div class="shell atlas-bar">' + brand +
    '<nav aria-label="Main navigation">' + links.join('') + '</nav></div>';
}

const footers = {
  default: 'Earth Explorer · Source links are included with each entry.',
  home: 'Earth Explorer · <a href="globe.html">3D Globe</a> · <a href="#atlas">Topics</a> · <a href="places.html">Cities</a>',
  places: 'Earth Explorer · <a href="./">Home</a>',
  city: 'Earth Explorer · <a href="./">Home</a> · <a href="globe.html">3D Globe</a>',
  state: 'Earth Explorer · <a href="https://www.geonames.org/export/">GeoNames city data</a> · <a href="https://www.naturalearthdata.com/">Natural Earth region identifiers</a>',
};

function renderChrome() {
  const body = document.body;
  const header = document.querySelector('[data-site-header]');
  if (header && !header.innerHTML.trim()) {
    header.innerHTML = body.dataset.chrome === 'masthead' ? mastheadHeader() : topicHeader();
  }
  const footer = document.querySelector('[data-site-footer]');
  if (footer && !footer.innerHTML.trim()) {
    const variant = body.dataset.footer || 'default';
    footer.innerHTML = '<div class="shell">' + (footers[variant] || footers.default) + '</div>';
  }
}

renderChrome();
document.addEventListener('DOMContentLoaded', renderChrome);
