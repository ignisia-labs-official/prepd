(function () {
  'use strict';

  var root = document.documentElement;
  var reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  function reduceMotion() { return reduceQuery.matches; }
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  /* Only hide reveal content once this script is running, so a load failure cannot blank the page. */
  if ('IntersectionObserver' in window) root.classList.add('reveal-ready');

  /* Year in footer */
  var yr = document.getElementById('yr');
  if (yr) yr.textContent = new Date().getFullYear();
