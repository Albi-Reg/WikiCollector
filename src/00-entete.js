// ==UserScript==
// @name         WikiUI — surcouche WikiMasters
// @namespace    https://albi-reg.github.io/WikiCollector/
// @version      0.42.0
// @description  Collection personnalisable, vues enregistrables, fiche carte tactile et prix moyens mémorisés pour WikiMasters. Ne joue jamais à ta place.
// @match        https://www.wiki-masters.com/*
// @match        https://wiki-masters.com/*
// @run-at       document-start
// @inject-into  page
// @grant        none
// @updateURL    https://raw.githubusercontent.com/Albi-Reg/WikiCollector/main/wikicollector.user.js
// @downloadURL  https://raw.githubusercontent.com/Albi-Reg/WikiCollector/main/wikicollector.user.js
// ==/UserScript==
// Fichier reconstruit par build.mjs à partir du dossier src/ : ne pas le modifier à la main (modifier src/, puis node build.mjs).
(function () {
  "use strict";
  if (window.__wcx) return;
  window.__wcx = true;

