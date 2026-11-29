/* =========================================================================
   form.js — Rendu du formulaire officiel, collecte des données,
   brouillon hors-ligne et soumission (enregistrement + PDF automatique).
   ========================================================================= */
(function (global) {
  "use strict";

  var R = global.RR;
  var D = global.RR_CHAMPS;
  var CFG = global.RR_CONFIG || {};
  var esc = R.esc;

  var conteneur = null;   /* élément qui reçoit le HTML du formulaire */
  var donnees = {};       /* objet en cours de saisie (sections A → Q) */
  var minuteur = null;

  /* -----------------------------------------------------------------------
     CHEMINS DE DONNÉES (a.b / a[0].b)
     ----------------------------------------------------------------------- */
  function setPath(obj, path, value) {
    var parts = path.replace(/\[(\d+)\]/g, ".$1").split(".");
    var o = obj;
    for (var i = 0; i < parts.length - 1; i++) {
      var p = parts[i];
      if (o[p] === null || typeof o[p] !== "object") {
        o[p] = /^\d+$/.test(parts[i + 1]) ? [] : {};
      }
      o = o[p];
    }
    o[parts[parts.length - 1]] = value;
  }

  function idDe(path) {
    return "f_" + path.replace(/[^A-Za-z0-9]+/g, "_");
  }

  /* -----------------------------------------------------------------------
     GÉNÉRATION DE HTML
     ----------------------------------------------------------------------- */
  function optionsHTML(opts, valeur) {
    var html = "";
    for (var i = 0; i < opts.length; i++) {
      var v = opts[i][0], l = opts[i][1];
      html += '<option value="' + esc(v) + '"' +
              (String(valeur || "") === String(v) ? " selected" : "") + ">" +
              esc(l) + "</option>";
    }
    return html;
  }

  function champHTML(sec, c) {
    var path = sec.groupe + "." + c.n;
    var id = idDe(path);
    var cls = "champ" + (c.large ? " large" : "");
    var oblig = c.req ? ' <span class="ob">*</span>' : "";
    var aide = c.aide ? '<span class="aide">' + esc(c.aide) + "</span>" : "";
    var ouverture = '<div class="' + cls + '" data-champ="' + esc(path) + '">' +
                    '<label for="' + id + '">' + esc(c.l) + oblig + "</label>";
    var valeur = "";
    var attr = ' id="' + id + '" data-path="' + esc(path) + '"';

    if (c.t === "select") {
      return ouverture +
        '<select' + attr + ' data-type="text">' +
          optionsHTML(c.opts, valeur) +
        "</select>" + aide + "</div>";
    }
    if (c.t === "area") {
      return ouverture +
        '<textarea' + attr + ' rows="3"' +
        (c.maj === "upper" ? ' data-maj="upper"' : "") + "></textarea>" +
        aide + "</div>";
    }
    if (c.t === "combo") {
      /* Liste déroulante filtrable : champ de saisie + suggestions.
         La valeur finale doit appartenir à c.liste (voir valider()). */
      var idListe = "liste_" + id;
      return ouverture +
        '<div class="combo">' +
          '<input type="text"' + attr + ' data-type="text"' +
            (c.maj === "upper" ? ' data-maj="upper"' : "") +
            ' autocomplete="off" spellcheck="false" role="combobox"' +
            ' aria-expanded="false" aria-autocomplete="list"' +
            ' aria-controls="' + idListe + '"' +
            ' placeholder="Tapez pour filtrer…">' +
          '<ul class="combo-liste" id="' + idListe + '" role="listbox" hidden></ul>' +
        "</div>" + aide + "</div>";
    }
    var type = c.t === "num" ? "number" : (c.t === "date" ? "text" : "text");
    attr += ' data-type="' + (c.t === "num" ? "num" : "text") + '"';
    if (c.t === "date") { attr += ' inputmode="numeric" placeholder="JJ/MM/AAAA"'; }
    if (c.tel) { attr += ' inputmode="tel"'; }
    if (c.maj === "upper") { attr += ' data-maj="upper"'; }
    if (c.t === "num") { attr += ' min="0" inputmode="numeric"'; }
    return ouverture +
      '<input type="' + type + '"' + attr + ' value="">' + aide + "</div>";
  }

  function sectionHTML(sec) {
    var corps = '<div class="champs">';
    for (var i = 0; i < sec.champs.length; i++) {
      corps += champHTML(sec, sec.champs[i]);
    }
    corps += "</div>";
    return '<details class="section-form" data-sec="' + sec.lettre + '" open>' +
             "<summary>" + sec.lettre + ". " + esc(sec.titre) +
             '<span class="badge" data-badge="' + sec.lettre + '">0</span></summary>' +
             '<div class="corps">' + corps + "</div></details>";
  }

  /* --- Tableau répétable (personnel, manuels…) --- */
  function ligneRepeat(cle, colonnes, i, cleTitre, def) {
    def = def || {};
    var valeurFixe = def.valeurs ? def.valeurs[i] : undefined;
    var html = '<tr><td class="num">' + (i + 1) + "</td>";
    for (var j = 0; j < colonnes.length; j++) {
      var c = colonnes[j];
      var n = (cleTitre && c.n === "titre") ? cleTitre : c.n;
      var path = cle + "[" + i + "]." + n;
      var style = c.w ? ' style="width:' + c.w + '"' : "";
      var attrs = ' data-path="' + esc(path) + '" data-n="' + n + '"' +
                  ' data-type="' + (c.t === "num" ? "num" : "text") + '"';
      if (c.maj === "upper") { attrs += ' data-maj="upper"'; }
      if (c.tel) { attrs += ' inputmode="tel"'; }
      if (c.t === "date") { attrs += ' placeholder="JJ/MM/AAAA"'; }
      if (c.t === "num") { attrs += ' min="0" inputmode="numeric"'; }

      /* Titre imprimé par le modèle officiel (K, M) : non modifiable.
         On verse aussi la valeur dans l'objet de saisie : le champ est
         readonly, il n'écrirait jamais `donnees` lui-même, et le brouillon
         (donc l'aperçu PDF) partirait sans libellé. */
      var estValeurFixe = valeurFixe !== undefined && n === (cleTitre || "titre");
      if (estValeurFixe) {
        attrs += ' readonly class="fixe"';
        setPath(donnees, path, valeurFixe);
      }

      html += "<td" + style + ">";
      if (c.t === "select") {
        html += "<select" + attrs + ">" + optionsHTML(c.opts, "") + "</select>";
      } else {
        html += "<input" + attrs + ' value="' + esc(estValeurFixe ? valeurFixe : "") + '">';
      }
      html += "</td>";
    }
    if (!def.fixe) {
      html += '<td class="col-actions">' +
              '<button type="button" class="suppr js-suppr" title="Supprimer la ligne">×</button>' +
              "</td>";
    }
    html += "</tr>";
    return html;
  }

  function tableauRepeatHTML(def) {
    var cleTitre = def.cle_titre;
    var existantes = (donnees[def.cle] || []).length;
    var nb = def.valeurs ? def.valeurs.length
           : (def.fixe ? Math.max(def.min || 1, existantes)
                       : Math.max(def.min || 1, existantes, 1));
    var aide = def.fixe
      ? "Nombre de lignes fixé selon le modèle officiel."
      : "complétez autant de lignes que nécessaire.";
    var html =
      '<details class="section-form" open>' +
        "<summary>" + def.lettre + ". " + esc(def.titre) +
        '<span class="badge" data-badge="' + esc(def.lettre) + '">0</span></summary>' +
        '<div class="corps">' +
          '<div class="petit mb">' + esc(def.soustitre || "") + " — " + aide + "</div>" +
          '<div class="table-defilement">' +
          '<table class="table-saisie" data-repeat="' + def.cle + '">' +
            "<thead><tr><th style=\"width:44px;\">N°</th>";
    for (var j = 0; j < def.colonnes.length; j++) {
      html += "<th" + (def.colonnes[j].w ? ' style="width:' + def.colonnes[j].w + '"' : "") +
              ">" + esc(def.colonnes[j].l) + "</th>";
    }
    if (!def.fixe) { html += '<th style="width:40px;"></th>'; }
    html += "</tr></thead><tbody>";
    for (var i = 0; i < nb; i++) {
      html += ligneRepeat(def.cle, def.colonnes, i, cleTitre, def);
    }
    html += "</tbody></table></div>";
    if (!def.fixe) {
      html += '<div class="mt"><button type="button" class="btn gris petit js-ajout" ' +
              'data-repeat="' + def.cle + '">＋ Ajouter une ligne</button></div>';
    }
    html += "</div></details>";
    return html;
  }

  /* --- H. Classes double-flux --- */
  function doubleFluxHTML() {
    var html = '<details class="section-form" open>' +
      '<summary>H. CLASSES DOUBLE-FLUX' +
      '<span class="badge" data-badge="H">0</span></summary><div class="corps">' +
      '<div class="petit mb">Une ligne par niveau — le Total (T) se calcule ' +
      'automatiquement (G + F).</div>' +
      '<div class="table-defilement"><table class="table-saisie df" data-table="double_flux">' +
      '<thead><tr>';
    D.DOUBLE_FLUX.niveaux.forEach(function (n) {
      html += '<th colspan="4" class="grp df">' + esc(n[1]) + '</th>';
    });
    html += '</tr><tr>';
    D.DOUBLE_FLUX.niveaux.forEach(function () {
      html += '<th class="df">Nb Cl</th><th class="df">G</th>' +
              '<th class="df">F</th><th class="df">T</th>';
    });
    html += '</tr></thead><tbody><tr>';
    D.DOUBLE_FLUX.niveaux.forEach(function (n) {
      var cle = n[0];
      ["nb_classes", "g", "f"].forEach(function (champ) {
        html += '<td><input type="number" min="0" inputmode="numeric"' +
          ' data-type="num" data-path="double_flux.' + cle + '.' + champ + '"' +
          ' data-n="' + champ + '" data-niveau="' + cle + '"' +
          ' data-recalc="df" value="0"></td>';
      });
      html += '<td><input type="number" min="0" inputmode="numeric"' +
        ' data-type="num" readonly class="calc"' +
        ' data-path="double_flux.' + cle + '.t"' +
        ' data-n="t" data-niveau="' + cle + '" value="0"></td>';
    });
    html += '</tr></tbody></table></div></div></details>';
    return html;
  }

  /* --- I. Classes multigrades --- */
  function multigradesHTML() {
    var combos = D.MULTIGRADES.combinaisons;
    var html = '<details class="section-form" open>' +
      '<summary>I. CLASSES MULTIGRADES' +
      '<span class="badge" data-badge="I">0</span></summary><div class="corps">' +
      '<div class="petit mb">15 combinaisons — saisir le nombre de classes et les ' +
      'effectifs GP1 / GP2 (G et F). Les totaux (T et TOTAL) se calculent ' +
      'automatiquement.</div>' +
      '<div class="table-defilement"><table class="table-saisie mg" data-table="multigrades">' +
      '<thead>' +
      '<tr>' +
        '<th rowspan="2" colspan="2" class="grp mg">Nombre de classes et effectifs ' +
          'des groupes pédagogiques (GP)</th>' +
        '<th colspan="3" class="grp mg-etapes">Combinaisons d\'étapes</th>' +
        '<th colspan="2" class="grp mg-contigues">Combinaisons contigües</th>' +
        '<th colspan="10" class="grp mg-eloignees">Combinaisons éloignées</th>' +
        '<th rowspan="2" class="grp mg-total">TOTAL</th>' +
      '</tr><tr>';
    combos.forEach(function (c) {
      html += '<th class="mg">' + esc(c[1]) + '</th>';
    });
    html += '</tr></thead><tbody>';

    /* Nombre de classes */
    html += '<tr><td colspan="2" class="lbl-mg">Nombre de classes</td>';
    combos.forEach(function (c) {
      html += '<td><input type="number" min="0" inputmode="numeric"' +
        ' data-type="num" data-path="multigrades.' + c[0] + '.nb_classes"' +
        ' data-n="nb_classes" data-combo="' + c[0] + '"' +
        ' data-recalc="mg" value="0"></td>';
    });
    html += '<td class="total-mg"><input type="number" readonly class="calc"' +
      ' data-total-col="nb_classes" value="0"></td></tr>';

    /* Blocs GP1, GP2 et total GP1+GP2 */
    function bloc(titre, prefixe, cls, lecture) {
      var ro = lecture ? ' readonly class="calc"' : '';
      var out = '<tr><td rowspan="3" class="cat-mg ' + cls + '">' + titre + '</td>' +
                '<td class="lbl-mg">Garçons</td>';
      combos.forEach(function (c) {
        out += '<td><input type="number" min="0" inputmode="numeric"' +
          ' data-type="num"' + ro +
          ' data-path="multigrades.' + c[0] + '.' + prefixe + '_g"' +
          ' data-n="' + prefixe + '_g" data-combo="' + c[0] + '"' +
          (lecture ? '' : ' data-recalc="mg"') + ' value="0"></td>';
      });
      out += '<td class="total-mg"><input type="number" readonly class="calc"' +
        ' data-total-col="' + prefixe + '_g" value="0"></td></tr>';

      out += '<tr><td class="lbl-mg">Filles</td>';
      combos.forEach(function (c) {
        out += '<td><input type="number" min="0" inputmode="numeric"' +
          ' data-type="num"' + ro +
          ' data-path="multigrades.' + c[0] + '.' + prefixe + '_f"' +
          ' data-n="' + prefixe + '_f" data-combo="' + c[0] + '"' +
          (lecture ? '' : ' data-recalc="mg"') + ' value="0"></td>';
      });
      out += '<td class="total-mg"><input type="number" readonly class="calc"' +
        ' data-total-col="' + prefixe + '_f" value="0"></td></tr>';

      out += '<tr><td class="lbl-mg">Total</td>';
      combos.forEach(function (c) {
        out += '<td><input type="number" min="0" inputmode="numeric"' +
          ' data-type="num" readonly class="calc"' +
          ' data-path="multigrades.' + c[0] + '.' + prefixe + '_t"' +
          ' data-n="' + prefixe + '_t" data-combo="' + c[0] + '" value="0"></td>';
      });
      out += '<td class="total-mg"><input type="number" readonly class="calc"' +
        ' data-total-col="' + prefixe + '_t" value="0"></td></tr>';
      return out;
    }

    html += bloc("Effectif GP1", "gp1", "gp1", false) +
            bloc("Effectif GP2", "gp2", "gp2", false) +
            bloc("Effectif total GP1 et GP2", "gp12", "gp12", true);
    html += '</tbody></table></div></div></details>';
    return html;
  }

  /* --- Récapitulation J (FRANÇAIS / ARABE) --- */
  var RECAP_CATS = [
    { cls: "inst", titre: "INSTITUTEURS" },
    { cls: "adj", titre: "INSTITUTEURS ADJOINTS" },
    { cls: "mc", titre: "MAÎTRES CONTRACTUELS" }
  ];

  function recapHTML() {
    var html = '<details class="section-form" open>' +
      '<summary>J. RÉCAPITULATION DU PERSONNEL (FRANÇAIS / ARABE / ANGLAIS)' +
      '<span class="badge" data-badge="J">0</span></summary><div class="corps">' +
      '<div class="petit mb">Totaux H / F / T — le Total se calcule automatiquement ' +
      '(H + F).</div>';
    D.RECAP.groupes.forEach(function (g) {
      html += "<h3>" + esc(g.titre) + "</h3>" +
        '<div class="table-defilement"><table class="table-saisie">' +
        '<thead><tr>';
      /* Rangée 1 : catégories (couleur pleine) */
      RECAP_CATS.forEach(function (c) {
        html += '<th colspan="3" class="grp ' + c.cls + '">' + c.titre + "</th>";
      });
      html += "</tr><tr>";
      /* Rangée 2 : H / F / T (teinte claire de la même couleur) */
      RECAP_CATS.forEach(function (c) {
        html += '<th class="' + c.cls + '">H</th>' +
                '<th class="' + c.cls + '">F</th>' +
                '<th class="' + c.cls + '">T</th>';
      });
      html += "</tr></thead><tbody><tr>";
      g.cles.forEach(function (c) {
        var estTotal = /_t$/.test(c[0]);
        var base = c[0].replace(/_t$/, "");
        html += '<td><input type="number" min="0" data-type="num"' +
          ' data-path="recap_personnel.' + g.cle + "." + c[0] + '"' +
          ' data-n="' + c[0] + '"' +
          (estTotal ? ' data-auto="1" data-totalde="' + base + '"' : "") +
          ' value="0"></td>';
      });
      html += "</tr></tbody></table></div>";
    });
    html += "</div></details>";
    return html;
  }

  /* --- K / L — tableaux fixes à lignes CI → CM2 et ligne TOTAL --- */
  function tableauFixeHTML(def, cleTable) {
    var groupes = def.groupes || def.categories;
    var avecNb = !!def.nb_classes;
    var html = '<details class="section-form" open>' +
      '<summary>' + esc(def.lettre) + '. ' + esc(def.titre) +
      '<span class="badge" data-badge="' + esc(def.lettre) + '">0</span>' +
      '</summary><div class="corps">' +
      '<div class="petit mb">' + esc(def.aide) + "</div>" +
      '<div class="table-defilement"><table class="table-saisie" ' +
      'data-table="' + cleTable + '"><thead><tr>' +
        '<th rowspan="2" style="width:70px;">COURS</th>' +
        (avecNb ? '<th rowspan="2">NBR<br>CLASSES</th>' : "");

    groupes.forEach(function (g) {
      html += '<th colspan="3" class="grp ' + g[2] + '">' + esc(g[1]) + "</th>";
    });
    html += "</tr><tr>";
    groupes.forEach(function (g) {
      html += '<th class="' + g[2] + '">G</th>' +
              '<th class="' + g[2] + '">F</th>' +
              '<th class="' + g[2] + '">T</th>';
    });
    html += "</tr></thead><tbody>";

    function cellule(path, c, total) {
      return "<td>" +
        '<input type="number" min="0" data-type="num"' +
        (total ? ' readonly class="calc"' : "") +
        ' data-path="' + path + '" data-n="' + c.n + '"' +
        (c.calc && !total ? ' data-calc="' + c.calc + '"' : "") +
        (c.auto ? ' data-auto="1"' : "") + ' value="0">' +
        "</td>";
    }

    def.lignes.forEach(function (l, i) {
      html += '<tr data-ligne="' + i + '">' +
        '<td class="libelle-ligne"><b>' + esc(l[1]) + "</b></td>";
      if (avecNb) {
        html += cellule(cleTable + "." + l[0] + ".nb_classes",
                        { n: "nb_classes" }, false);
      }
      def.colonnes.forEach(function (c) {
        html += cellule(cleTable + "." + l[0] + "." + c.n, c, false);
      });
      html += "</tr>";
    });

    html += '<tr data-ligne="total" class="totale">' +
      '<td class="libelle-ligne"><b>TOTAL</b></td>';
    if (avecNb) {
      html += cellule(cleTable + "_total.nb_classes", { n: "nb_classes" }, true);
    }
    def.colonnes.forEach(function (c) {
      html += cellule(cleTable + "_total." + c.n, c, true);
    });
    html += "</tr></tbody></table></div></div></details>";
    return html;
  }

  function effectifsHTML() {
    return tableauFixeHTML(D.EFFECTIFS, "effectifs");
  }

  function handicapesHTML() {
    return tableauFixeHTML(D.HANDICAPES, "handicaps");
  }

  /* --- Mobiliers M --- */
  function mobilierHTML() {
    var cols = D.MOBILIER.colonnes;
    var html = '<details class="section-form" open>' +
      '<summary>' + esc(D.MOBILIER.lettre) + '. ' + esc(D.MOBILIER.titre) +
      '<span class="badge" data-badge="' + esc(D.MOBILIER.lettre) + '">0</span>' +
      '</summary><div class="corps">' +
      '<div class="petit mb">Total = Bon + À réparer (calcul automatique, modifiable).</div>' +
      '<div class="table-defilement"><table class="table-saisie">' +
      '<thead><tr><th style="width:34%;">Mobilier</th>';
    cols.forEach(function (c) { html += "<th>" + esc(c.l) + "</th>"; });
    html += '<th style="width:40px;"></th></tr></thead><tbody>';
    D.MOBILIER.lignes.forEach(function (l) {
      html += '<tr data-ligne="' + l[0] + '"><td><b>' + esc(l[1]) + "</b></td>";
      cols.forEach(function (c) {
        var path = "mobilier." + l[0] + "." + c.n;
        html += '<td><input type="number" min="0" data-path="' + path +
                '" data-n="' + c.n + '" data-type="num"' +
                (c.auto ? ' data-auto="1"' : "") + ' value="0"></td>';
      });
      html += '<td class="col-actions"><button type="button" class="suppr js-zero" ' +
              'title="Remettre à zéro">∅</button></td></tr>';
    });
    html += "</tbody></table></div></div></details>";
    return html;
  }

  /* -----------------------------------------------------------------------
     CONSTRUCTION GLOBALE
     ----------------------------------------------------------------------- */
  function construire(el) {
    conteneur = el;
    var html = "";

    /* Navigation rapide A → Q */
    html += '<div class="carte"><div style="display:flex; gap:6px; flex-wrap:wrap;">';
    D.SECTIONS.forEach(function (s) {
      html += '<a class="btn gris petit" href="#sec_' + s.lettre + '" ' +
              'data-aller="' + s.lettre + '">' + s.lettre + "</a>";
    });
    ["H", "I", "J", "K", "L", "M", "N", "O", "P", "Q"].forEach(function (l) {
      html += '<a class="btn gris petit" href="#sec_' + l + '" data-aller="' + l + '">' +
              l + "</a>";
    });
    html += "</div></div>";

    D.SECTIONS.forEach(function (s) {
      html += '<div id="sec_' + s.lettre + '">' + sectionHTML(s) + "</div>";
    });

    html += '<div id="sec_H">' + doubleFluxHTML() + "</div>";
    html += '<div id="sec_I">' + multigradesHTML() + "</div>";

    html += '<div id="sec_J">' + tableauRepeatHTML({
      lettre: "J", cle: "enseignant", titre: "SITUATION DU PERSONNEL ENSEIGNANT",
      colonnes: D.PERSONNEL[0].colonnes, min: D.PERSONNEL[0].min, fixe: true,
      soustitre: "19 lignes — inscrire le Directeur et mettre le cours qu'il tient ou préciser s'il est déchargé"
    }) + "</div>";

    D.PERSONNEL.slice(1).forEach(function (p) {
      html += '<div id="sec_' + p.cle + '">' + tableauRepeatHTML({
        lettre: "", cle: p.cle, titre: p.titre, colonnes: p.colonnes,
        min: p.min, fixe: true,
        soustitre: p.min + " lignes — laisser vide s'il n'y en a pas"
      }) + "</div>";
    });

    html += '<div id="sec_recap">' + recapHTML() + "</div>";
    html += '<div id="sec_K">' + effectifsHTML() + "</div>";
    html += '<div id="sec_L">' + handicapesHTML() + "</div>";
    html += '<div id="sec_M">' + mobilierHTML() + "</div>";

    D.LISTES.forEach(function (L) {
      html += '<div id="sec_' + L.lettre + '">' + tableauRepeatHTML({
        lettre: L.lettre, cle: L.cle, titre: L.titre,
        colonnes: D.COLONNES_LISTE, min: L.min,
        cle_titre: L.cle_titre, soustitre: L.soustitre,
        fixe: !!L.fixe, valeurs: L.valeurs
      }) + "</div>";
    });

    conteneur.innerHTML = html;
    attacherEvenements();
    mettreAJourBadges();
  }

  /* -----------------------------------------------------------------------
     ÉVÉNEMENTS DÉLÉGUÉS
     ----------------------------------------------------------------------- */
  function attacherEvenements() {
    conteneur.addEventListener("input", onInput);
    conteneur.addEventListener("change", onInput);
    conteneur.addEventListener("click", onClick);
    /* --- Listes déroulantes filtrables (combo) --- */
    conteneur.addEventListener("focusin", onComboFocusIn);
    conteneur.addEventListener("focusout", onComboFocusOut);
    conteneur.addEventListener("keydown", onComboKeyDown);
    /* Empêche le champ de perdre le focus avant le clic sur une option. */
    conteneur.addEventListener("mousedown", function (ev) {
      if (ev.target.closest && ev.target.closest(".combo-option")) {
        ev.preventDefault();
      }
    });
  }

  /* -----------------------------------------------------------------------
     LISTES DÉROULANTES FILTRABLES (combo)
     ----------------------------------------------------------------------- */

  /** Forme normalisée pour comparer : ni accents, ni casse, ni doubles espaces. */
  function normaliser(s) {
    return String(s === null || s === undefined ? "" : s)
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Za-z0-9]+/g, " ")
      .trim()
      .toUpperCase();
  }

  /** Définition du champ (champs.js) à partir de son data-path. */
  function defDeChamp(path) {
    var parties = String(path || "").split(".");
    if (parties.length < 2) { return null; }
    for (var i = 0; i < D.SECTIONS.length; i++) {
      var s = D.SECTIONS[i];
      if (s.groupe !== parties[0]) { continue; }
      for (var j = 0; j < s.champs.length; j++) {
        if (s.champs[j].n === parties[1]) { return s.champs[j]; }
      }
    }
    return null;
  }

  function ulDe(input) {
    var wrap = input && input.closest ? input.closest(".combo") : null;
    return wrap ? wrap.querySelector(".combo-liste") : null;
  }

  /** Ouvre la liste. `tout` = afficher la liste complète (ignorer le filtre). */
  function afficherCombo(input, tout) {
    var ul = ulDe(input);
    if (!ul) { return; }
    var def = defDeChamp(input.getAttribute("data-path"));
    var liste = (def && def.liste) || [];
    var q = tout ? "" : normaliser(input.value);
    var propositions = [];
    for (var i = 0; i < liste.length; i++) {
      if (!q || normaliser(liste[i]).indexOf(q) !== -1) {
        propositions.push(liste[i]);
      }
    }

    if (!propositions.length) {
      ul.innerHTML = '<li class="combo-vide" role="option" aria-disabled="true">' +
        "Aucune correspondance dans la liste — effacez pour tout voir.</li>";
    } else {
      ul.innerHTML = propositions.map(function (v) {
        var actif = normaliser(v) === q && q !== "";
        return '<li class="combo-option' + (actif ? " actif" : "") +
               '" role="option" aria-selected="' + (actif ? "true" : "false") +
               '" data-val="' + esc(v) + '">' + esc(v) + "</li>";
      }).join("");
    }
    ul.setAttribute("data-i", "-1");
    ul.hidden = false;
    input.setAttribute("aria-expanded", "true");
    var wrap = input.closest(".combo");
    if (wrap) { wrap.classList.add("ouvert"); }
  }

  function fermerCombo(input) {
    var ul = ulDe(input);
    if (ul) { ul.hidden = true; ul.setAttribute("data-i", "-1"); }
    input.setAttribute("aria-expanded", "false");
    var wrap = input.closest(".combo");
    if (wrap) { wrap.classList.remove("ouvert"); }
  }

  function choisirCombo(input, valeur) {
    input.value = valeur;
    fermerCombo(input);
    /* On rejoue la logique existante (stockage, badges, brouillon).
       La liste est déjà fermée : onInput ne la rouvre pas. */
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
  }

  function onComboFocusIn(ev) {
    var input = ev.target;
    if (input.tagName === "INPUT" && input.closest(".combo")) {
      afficherCombo(input, input.value === "");
    }
  }

  function onComboFocusOut(ev) {
    var input = ev.target;
    if (!input.closest || !input.closest(".combo")) { return; }
    var rel = ev.relatedTarget;
    if (rel && input.closest(".combo").contains(rel)) { return; }
    fermerCombo(input);
  }

  function onComboKeyDown(ev) {
    var input = ev.target;
    if (input.tagName !== "INPUT" || !input.closest(".combo")) { return; }
    var ul = ulDe(input);

    if (!ul || ul.hidden) {
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        afficherCombo(input);
      }
      return;
    }

    var opts = ul.querySelectorAll(".combo-option");
    if (!opts.length) {
      if (ev.key === "Escape") { ev.preventDefault(); fermerCombo(input); }
      return;
    }

    var i = parseInt(ul.getAttribute("data-i") || "-1", 10);

    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      i = (i + 1) % opts.length;
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      i = (i - 1 + opts.length) % opts.length;
    } else if (ev.key === "Enter") {
      if (i >= 0 && opts[i]) {
        ev.preventDefault();
        choisirCombo(input, opts[i].getAttribute("data-val"));
      }
      return;
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      fermerCombo(input);
      return;
    } else {
      return;
    }

    ul.setAttribute("data-i", String(i));
    for (var k = 0; k < opts.length; k++) {
      opts[k].classList.toggle("actif", k === i);
    }
    if (opts[i] && opts[i].scrollIntoView) {
      opts[i].scrollIntoView({ block: "nearest" });
    }
  }

  function onInput(ev) {
    var el = ev.target;
    var path = el.getAttribute("data-path");
    if (!path) { return; }

    if (el.getAttribute("data-maj") === "upper" && el.tagName === "INPUT") {
      var pos = el.selectionStart;
      el.value = el.value.toUpperCase();
      if (pos !== null) { try { el.setSelectionRange(pos, pos); } catch (e) {} }
    }

    var type = el.getAttribute("data-type");
    var v = el.value;
    if (type === "num") {
      v = v === "" ? 0 : (isNaN(parseFloat(v)) ? 0 : parseFloat(v));
    }
    setPath(donnees, path, v);

    /* --- Calculs automatiques --- */
    var recalc = el.getAttribute("data-recalc");
    if (recalc === "df") { recalcDoubleFlux(); }
    else if (recalc === "mg") { recalcMultigrades(); }
    var calc = el.getAttribute("data-calc");
    if (calc) { calcTotalLigne(el, calc); }
    if (el.getAttribute("data-n") === "bon" || el.getAttribute("data-n") === "a_reparer") {
      calcTotalMobilier(el);
    }
    /* Tableaux K (effectifs) et L (handicapés) : ligne TOTAL. */
    var tableFixe = el.closest && el.closest("table[data-table]");
    if (tableFixe && el.getAttribute("data-n") !== "total") {
      var nomTable = tableFixe.getAttribute("data-table");
      if (nomTable === "effectifs") { sommerTable("effectifs", D.EFFECTIFS); }
      if (nomTable === "handicaps") { sommerTable("handicaps", D.HANDICAPES); }
    }
    var nomChamp = el.getAttribute("data-n");
    if (nomChamp && /_[hf]$/.test(nomChamp)) {
      calcRecap(el, nomChamp.replace(/_[hf]$/, ""));
    }
    var totalde = el.getAttribute("data-totalde");
    if (totalde !== null) {
      /* l'utilisateur a saisi le total lui-même : on ne le recalcule plus */
      el.removeAttribute("data-auto");
    }

    /* Liste déroulante filtrable : on filtre à chaque frappe, mais seulement
       si la liste est déjà ouverte (après un choix, elle reste fermée). */
    if (el.closest && el.closest(".combo")) {
      var ulSaisie = ulDe(el);
      if (ulSaisie && !ulSaisie.hidden) { afficherCombo(el); }
    }

    mettreAJourBadges();
    sauverBrouillon();
  }

  function calcTotalLigne(el, pre) {
    var tr = el.closest("tr");
    if (!tr) { return; }
    var g = tr.querySelector('[data-n="' + pre + '_g"]');
    var f = tr.querySelector('[data-n="' + pre + '_f"]');
    var t = tr.querySelector('[data-n="' + pre + '_t"]');
    if (!g || !f || !t) { return; }
    var somme = (parseFloat(g.value) || 0) + (parseFloat(f.value) || 0);
    t.value = somme;
    setPath(donnees, t.getAttribute("data-path"), somme);
  }

  function calcTotalMobilier(el) {
    var tr = el.closest("tr");
    if (!tr) { return; }
    var total = tr.querySelector('[data-n="total"]');
    if (!total || !total.hasAttribute("data-auto")) { return; }
    var bon = tr.querySelector('[data-n="bon"]');
    var rep = tr.querySelector('[data-n="a_reparer"]');
    var somme = (parseFloat(bon && bon.value) || 0) + (parseFloat(rep && rep.value) || 0);
    total.value = somme;
    setPath(donnees, total.getAttribute("data-path"), somme);
  }

  /** Ligne TOTAL d'un tableau fixe K / L = somme des six cours. */
  function sommerTable(cleTable, def) {
    var table = conteneur.querySelector('table[data-table="' + cleTable + '"]');
    if (!table) { return; }
    var cols = def.colonnes.map(function (c) { return c.n; });
    if (def.nb_classes) { cols = ["nb_classes"].concat(cols); }
    var total = table.querySelector('tr[data-ligne="total"]');
    if (!total) { return; }
    cols.forEach(function (col) {
      var somme = 0;
      def.lignes.forEach(function (l, i) {
        var tr = table.querySelector('tr[data-ligne="' + i + '"]');
        var el = tr && tr.querySelector('[data-n="' + col + '"]');
        somme += el ? (parseFloat(el.value) || 0) : 0;
      });
      var cible = total.querySelector('[data-n="' + col + '"]');
      if (cible) {
        cible.value = somme;
        setPath(donnees, cible.getAttribute("data-path"), somme);
      }
    });
  }

  /** Recalcule T = G + F et la ligne TOTAL des tableaux K / L. */
  function recalculerTableauxFixes() {
    [["effectifs", D.EFFECTIFS], ["handicaps", D.HANDICAPES]]
      .forEach(function (paire) {
        var cleTable = paire[0], def = paire[1];
        if (!def) { return; }
        var table = conteneur.querySelector(
          'table[data-table="' + cleTable + '"]');
        if (!table) { return; }
        var prefixes = (def.groupes || def.categories).map(function (g) {
          return g[0];
        });
        def.lignes.forEach(function (l, i) {
          var tr = table.querySelector('tr[data-ligne="' + i + '"]');
          if (!tr) { return; }
          prefixes.forEach(function (pre) {
            var g = tr.querySelector('[data-n="' + pre + '_g"]');
            var f = tr.querySelector('[data-n="' + pre + '_f"]');
            var t = tr.querySelector('[data-n="' + pre + '_t"]');
            if (!g || !f || !t) { return; }
            var somme = (parseFloat(g.value) || 0) +
                        (parseFloat(f.value) || 0);
            t.value = somme;
            setPath(donnees, t.getAttribute("data-path"), somme);
          });
        });
        sommerTable(cleTable, def);
      });
  }

  /** H — Double-flux : T = G + F pour chaque niveau. */
  function recalcDoubleFlux() {
    if (!D.DOUBLE_FLUX) { return; }
    D.DOUBLE_FLUX.niveaux.forEach(function (n) {
      var cle = n[0];
      var g = valeurChamp("double_flux." + cle + ".g");
      var f = valeurChamp("double_flux." + cle + ".f");
      var t = g + f;
      var el = conteneur.querySelector(
        'input[data-path="double_flux.' + cle + '.t"]');
      if (el) { el.value = t; }
      setPath(donnees, "double_flux." + cle + ".t", t);
    });
  }

  /** I — Multigrades : totaux de ligne, total GP1+GP2 et colonne TOTAL. */
  function recalcMultigrades() {
    if (!D.MULTIGRADES) { return; }
    var combos = D.MULTIGRADES.combinaisons;
    var cumuls = {};

    function lire(cle, n) {
      var el = conteneur.querySelector(
        'input[data-combo="' + cle + '"][data-n="' + n + '"]');
      return el ? (parseFloat(el.value) || 0) : 0;
    }
    function ecrire(cle, n, v) {
      var el = conteneur.querySelector(
        'input[data-combo="' + cle + '"][data-n="' + n + '"]');
      if (el) { el.value = v; }
      setPath(donnees, "multigrades." + cle + "." + n, v);
    }

    combos.forEach(function (c) {
      var cle = c[0];
      var gp1g = lire(cle, "gp1_g"), gp1f = lire(cle, "gp1_f");
      var gp2g = lire(cle, "gp2_g"), gp2f = lire(cle, "gp2_f");
      var gp1t = gp1g + gp1f, gp2t = gp2g + gp2f;
      ecrire(cle, "gp1_t", gp1t);
      ecrire(cle, "gp2_t", gp2t);
      ecrire(cle, "gp12_g", gp1g + gp2g);
      ecrire(cle, "gp12_f", gp1f + gp2f);
      ecrire(cle, "gp12_t", gp1t + gp2t);

      ["nb_classes", "gp1_g", "gp1_f", "gp1_t", "gp2_g", "gp2_f", "gp2_t",
       "gp12_g", "gp12_f", "gp12_t"].forEach(function (n) {
        if (!cumuls[n]) { cumuls[n] = 0; }
        cumuls[n] += lire(cle, n);
      });
    });

    Object.keys(cumuls).forEach(function (n) {
      var el = conteneur.querySelector('[data-total-col="' + n + '"]');
      if (el) { el.value = cumuls[n]; }
    });
  }

  /** Valeur numérique d'un champ identifié par son data-path. */
  function valeurChamp(path) {
    var el = conteneur.querySelector('[data-path="' + path + '"]');
    return el ? (parseFloat(el.value) || 0) : 0;
  }

  /** Récapitulation J : Total = H + F. */
  function calcRecap(el, base) {
    var tr = el.closest("tr");
    if (!tr) { return; }
    var h = tr.querySelector('[data-n="' + base + '_h"]');
    var f = tr.querySelector('[data-n="' + base + '_f"]');
    var t = tr.querySelector('[data-n="' + base + '_t"]');
    if (!h || !f || !t) { return; }
    var somme = (parseFloat(h.value) || 0) + (parseFloat(f.value) || 0);
    t.value = somme;
    setPath(donnees, t.getAttribute("data-path"), somme);
  }

  function onClick(ev) {
    var t = ev.target;

    /* --- Choix d'une valeur dans une liste déroulante filtrable --- */
    if (t.classList && t.classList.contains("combo-option")) {
      var wrap = t.closest(".combo");
      var champSaisie = wrap && wrap.querySelector("input");
      if (champSaisie) {
        choisirCombo(champSaisie, t.getAttribute("data-val"));
      }
      return;
    }

    if (t.classList.contains("js-ajout")) {
      var cle = t.getAttribute("data-repeat");
      var def = trouverDef(cle);
      var table = conteneur.querySelector('table[data-repeat="' + cle + '"]');
      var i = table.tBodies[0].rows.length;
      table.tBodies[0].insertAdjacentHTML("beforeend",
        ligneRepeat(cle, def.colonnes, i, def.cle_titre, def));
      renumerote(table);
      var dernier = table.tBodies[0].rows[i].querySelector("input, select");
      if (dernier) { dernier.focus(); }
      sauverBrouillon();
      return;
    }

    if (t.classList.contains("js-suppr")) {
      var table2 = t.closest("table");
      var tbody = table2.tBodies[0];
      if (tbody.rows.length <= 1) { return; }
      t.closest("tr").remove();
      renumerote(table2);
      /* purger les données de la ligne supprimée */
      reconstituerDonneesRepeat(table2.getAttribute("data-repeat"));
      sauverBrouillon();
      return;
    }

    if (t.classList.contains("js-zero")) {
      var tr = t.closest("tr");
      Array.prototype.forEach.call(tr.querySelectorAll("input"), function (inp) {
        inp.value = 0;
        setPath(donnees, inp.getAttribute("data-path"), 0);
      });
      sauverBrouillon();
      return;
    }

    var lien = t.getAttribute && t.getAttribute("data-aller");
    if (lien) {
      ev.preventDefault();
      var cible = document.getElementById("sec_" + lien);
      if (!cible) { return; }
      var det = cible.querySelector("details");
      if (det) { det.open = true; }
      cible.scrollIntoView({ behavior: "smooth", block: "start" });
      var res = cible.querySelector("summary");
      if (res) { res.style.background = "#ffe8a3"; setTimeout(function () {
        res.style.background = ""; }, 1200); }
    }
  }

  function trouverDef(cle) {
    var liste = D.PERSONNEL.concat(D.LISTES);
    for (var i = 0; i < liste.length; i++) {
      if (liste[i].cle === cle) {
        if (!liste[i].colonnes) { liste[i].colonnes = D.COLONNES_LISTE; }
        return liste[i];
      }
    }
    return { colonnes: D.COLONNES_LISTE };
  }

  function renumerote(table) {
    var rows = table.tBodies[0].rows;
    var cle = table.getAttribute("data-repeat");
    Array.prototype.forEach.call(rows, function (tr, i) {
      var num = tr.querySelector(".num");
      if (num) { num.textContent = i + 1; }
      Array.prototype.forEach.call(tr.querySelectorAll("[data-n]"), function (el) {
        var n = el.getAttribute("data-n");
        var path = cle + "[" + i + "]." + n;
        el.setAttribute("data-path", path);
        el.id = idDe(path);
      });
      var btn = tr.querySelector(".js-suppr");
      if (btn) { btn.style.visibility = rows.length <= 1 ? "hidden" : "visible"; }
    });
  }

  function reconstituerDonneesRepeat(cle) {
    var table = conteneur.querySelector('table[data-repeat="' + cle + '"]');
    if (!table) { return; }
    var lignes = [];
    Array.prototype.forEach.call(table.tBodies[0].rows, function (tr) {
      var obj = {};
      Array.prototype.forEach.call(tr.querySelectorAll("[data-n]"), function (el) {
        var v = el.value;
        if (el.getAttribute("data-type") === "num") {
          v = v === "" ? 0 : (isNaN(parseFloat(v)) ? 0 : parseFloat(v));
        }
        obj[el.getAttribute("data-n")] = v;
      });
      lignes.push(obj);
    });
    donnees[cle] = lignes;
  }

  /* -----------------------------------------------------------------------
     REMPLISSAGE À PARTIR D'UN OBJET
     ----------------------------------------------------------------------- */
  /** Anciens rapports : le handicap générique de K devient la catégorie
   *  « handicapés moteur » de L, pour ne pas perdre le total saisi. */
  function reporterHandicapesAnciens(obj) {
    if (!obj || !obj.effectifs || typeof obj.effectifs !== "object") { return; }
    var deja = obj.handicaps;
    if (deja && typeof deja === "object" && Object.keys(deja).length) { return; }
    var out = {}, any = false;
    D.EFFECTIFS.lignes.forEach(function (l, i) {
      var src = Array.isArray(obj.effectifs) ? obj.effectifs[i]
                                             : obj.effectifs[l[0]];
      src = src && typeof src === "object" ? src : {};
      var g = parseFloat(src.hand_g) || 0;
      var f = parseFloat(src.hand_f) || 0;
      var t = parseFloat(src.hand_t) || 0;
      if (!t) { t = g + f; }
      if (g || f || t) { any = true; }
      out[l[0]] = { mot_g: g, mot_f: f, mot_t: t };
    });
    if (any) { obj.handicaps = out; }
  }

  function remplir(obj) {
    donnees = obj || {};
    reporterHandicapesAnciens(donnees);
    /* champs simples */
    Array.prototype.forEach.call(conteneur.querySelectorAll("[data-path]"), function (el) {
      if (el.hasAttribute("data-n")) { return; }   /* géré par les tableaux */
      var path = el.getAttribute("data-path");
      var v = getPath(donnees, path);
      if (v === undefined || v === null) { v = ""; }
      el.value = v;
    });
    /* tableaux répétables */
    ["enseignant", "suppleant", "malade", "manuels", "autre_manuel",
     "materiel", "autre_materiel"].forEach(function (cle) {
      var table = conteneur.querySelector('table[data-repeat="' + cle + '"]');
      if (!table) { return; }
      var def = trouverDef(cle);
      var lignes = donnees[cle];
      var tbody = table.tBodies[0];
      tbody.innerHTML = "";
      var nb = def.valeurs ? def.valeurs.length
             : Math.max(def.min || 1, lignes ? lignes.length : 0);
      for (var i = 0; i < nb; i++) {
        tbody.insertAdjacentHTML("beforeend",
          ligneRepeat(cle, def.colonnes, i, def.cle_titre, def));
      }
      renumerote(table);
      if (lignes) {
        Array.prototype.forEach.call(tbody.rows, function (tr, i) {
          Array.prototype.forEach.call(tr.querySelectorAll("[data-n]"), function (el) {
            if (el.readOnly) { return; }   /* titre officiel non modifiable */
            var v = lignes[i] && lignes[i][el.getAttribute("data-n")];
            if (v !== undefined && v !== null) { el.value = v; }
          });
        });
      }
    });
    /* effectifs / mobilier / récap */
    Array.prototype.forEach.call(
      conteneur.querySelectorAll('table [data-path][data-n]'), function (el) {
        if (el.readOnly) { return; }   /* titres officiels (N, P) : ne pas effacer */
        var v = getPath(donnees, el.getAttribute("data-path"));
        if (v === undefined || v === null) { v = el.type === "number" ? 0 : ""; }
        el.value = v;
      });

    /* Tableaux H / I / K / L : cellules calculées remplies après coup,
       y compris pour les anciens brouillons qui ne contiennent pas encore
       ces totaux. */
    recalcDoubleFlux();
    recalcMultigrades();
    recalculerTableauxFixes();

    mettreAJourBadges();
  }

  function getPath(obj, path) {
    var parts = path.replace(/\[(\d+)\]/g, ".$1").split(".");
    var o = obj;
    for (var i = 0; i < parts.length; i++) {
      if (o === null || o === undefined) { return undefined; }
      o = o[parts[i]];
    }
    return o;
  }

  /* -----------------------------------------------------------------------
     COLLECTE
     ----------------------------------------------------------------------- */
  function collecter() {
    var out = {};
    Array.prototype.forEach.call(conteneur.querySelectorAll("[data-path]"), function (el) {
      var v = el.value;
      if (el.getAttribute("data-type") === "num") {
        v = v === "" ? 0 : (isNaN(parseFloat(v)) ? 0 : parseFloat(v));
      }
      setPath(out, el.getAttribute("data-path"), v);
    });
    /* Lignes fixes du modèle (M : titres, O : désignations) : le libellé
       officiel est garanti, même si un DOM antérieur l'avait vidé. */
    D.LISTES.forEach(function (def) {
      if (!def.valeurs || !Array.isArray(out[def.cle])) { return; }
      var cleTitre = def.cle_titre || "titre";
      out[def.cle].forEach(function (row, i) {
        if (row && (row[cleTitre] === undefined || row[cleTitre] === "") &&
            def.valeurs[i] !== undefined) {
          row[cleTitre] = def.valeurs[i];
        }
      });
    });
    /* Les lignes entièrement vides des tableaux fixes sont écartées :
       le PDF renumérote lui-même les lignes de saisie restantes. */
    ["enseignant", "suppleant", "malade", "manuels", "autre_manuel",
     "materiel", "autre_materiel"].forEach(function (cle) {
      if (!Array.isArray(out[cle])) { return; }
      out[cle] = out[cle].filter(function (row) {
        return Object.keys(row).some(function (k) {
          var v = row[k];
          return v !== "" && v !== 0 && v !== null && v !== undefined;
        });
      });
    });
    return out;
  }

  /* -----------------------------------------------------------------------
     BADGES DE PROGRESSION
     ----------------------------------------------------------------------- */
  function mettreAJourBadges() {
    Array.prototype.forEach.call(
      conteneur.querySelectorAll("details.section-form"), function (det) {
        var badge = det.querySelector("[data-badge]");
        if (!badge) { return; }
        /* Les cellules calculées (readonly) ne comptent pas dans la
           progression : seules les vraies saisies sont dénombrées. */
        var champs = Array.prototype.filter.call(
          det.querySelectorAll("[data-path]"),
          function (el) { return !el.readOnly; });
        var remplis = 0;
        champs.forEach(function (el) {
          if (el.value !== "" && el.value !== "0" && el.value !== null) { remplis++; }
        });
        badge.textContent = remplis + "/" + champs.length;
        badge.style.background = (remplis >= champs.length && champs.length > 0)
          ? "#1e7a3c" : "#1f4e79";
      });
  }

  /* -----------------------------------------------------------------------
     BROUILLON HORS-LIGNE
     ----------------------------------------------------------------------- */
  function sauverBrouillon() {
    clearTimeout(minuteur);
    minuteur = setTimeout(function () {
      try {
        localStorage.setItem(CFG.LS_BROUILLON, JSON.stringify(donnees));
        var el = document.getElementById("statut-brouillon");
        if (el) {
          var h = new Date();
          el.textContent = "Brouillon enregistré à " +
            (h.getHours() < 10 ? "0" : "") + h.getHours() + ":" +
            (h.getMinutes() < 10 ? "0" : "") + h.getMinutes();
        }
      } catch (e) { /* stockage indisponible */ }
    }, 400);
  }

  function chargerBrouillon() {
    try {
      var s = localStorage.getItem(CFG.LS_BROUILLON);
      return s ? JSON.parse(s) : null;
    } catch (e) { return null; }
  }

  /* -----------------------------------------------------------------------
     VALIDATION
     ----------------------------------------------------------------------- */
  function valider() {
    var erreurs = [];
    Array.prototype.forEach.call(conteneur.querySelectorAll(".champ"), function (c) {
      c.classList.remove("invalid");
    });

    var obligatoires = [
      ["identification.nom_ecole", "le nom de l'école"],
      ["directeur.prenom_nom", "le nom du directeur"],
      ["directeur.telephone1", "le numéro de contact du directeur"]
    ];
    obligatoires.forEach(function (o) {
      var el = conteneur.querySelector('[data-path="' + o[0] + '"]');
      var v = el ? String(el.value || "").trim() : "";
      if (!v) {
        erreurs.push("Merci de renseigner " + o[1] + ".");
        var champ = el && el.closest(".champ");
        if (champ) { champ.classList.add("invalid"); }
      }
    });

    /* --- Champs à liste fermée (école, CODEC) ---
       La valeur saisie doit appartenir à la liste : sinon on bloque la
       soumission (aucun envoi réseau, aucun PDF) et on rouvre la liste
       complète pour guider le choix. Un champ facultatif vide est accepté. */
    D.SECTIONS.forEach(function (s) {
      s.champs.forEach(function (c) {
        if (c.t !== "combo" || !c.liste || !c.liste.length) { return; }
        var el = conteneur.querySelector(
          '[data-path="' + s.groupe + "." + c.n + '"]');
        if (!el) { return; }
        var v = String(el.value || "").trim();
        if (!v) { return; }          /* vide : géré par les obligatoires */
        var connu = c.liste.some(function (x) {
          return normaliser(x) === normaliser(v);
        });
        if (connu) { return; }
        erreurs.push("« " + v + " » ne figure pas dans la liste des " +
          (c.n === "codec" ? "CODEC" :
           c.n === "commune" ? "communes" : "écoles") +
          " : choisissez une valeur dans la liste déroulante.");
        var champ = el.closest(".champ");
        if (champ) { champ.classList.add("invalid"); }
        afficherCombo(el, true);
      });
    });

    /* au moins un enseignant nommé */
    var table = conteneur.querySelector('table[data-repeat="enseignant"]');
    if (table) {
      var vide = !Array.prototype.some.call(
        table.tBodies[0].rows, function (tr) {
          var p = tr.querySelector('[data-n="prenom"]');
          var n = tr.querySelector('[data-n="nom"]');
          return p && n && p.value.trim() && n.value.trim();
        });
      if (vide) {
        erreurs.push("Ajoutez au moins un enseignant (prénom et nom) " +
                     "dans la section J.");
      }
    }
    return erreurs;
  }

  /* -----------------------------------------------------------------------
     SOUMISSION : enregistrement + PDF automatique
     ----------------------------------------------------------------------- */
  async function soumettre(page) {
    var erreurs = valider();
    if (erreurs.length) {
      page.erreur(erreurs);
      var premier = conteneur.querySelector(".champ.invalid");
      if (premier) { premier.scrollIntoView({ behavior: "smooth", block: "center" }); }
      return false;
    }

    var donneesSaisies = collecter();
    donneesSaisies._submission_time = new Date().toISOString();
    donnees = donneesSaisies;

    /* 1. Toujours conserver localement (réseau faible) */
    try {
      localStorage.setItem(CFG.LS_BROUILLON, JSON.stringify(donneesSaisies));
    } catch (e) {}

    /* 1 bis. ANTI-DOUBLON : une école ne dépose qu'un seul rapport.
       On interroge le serveur (fonction SQL rapport_existe). Si un rapport
       existe déjà pour ce code école, on demande confirmation :
         • OK      → on remplace le rapport déjà enregistré (mise à jour)
         • Annuler → on abandonne totalement : rien n'est envoyé et
                     aucun PDF n'est généré. Aucun contournement possible.
       Hors-ligne (existe() renvoie null) : on passe directement à l'envoi,
       la file d'attente se synchronisera plus tard. */
    if (global.RRdb && global.RRdb.actif()) {
      page.progres("Vérification de l'existence d'un rapport…", 5);
      var deja = null;
      try {
        deja = await global.RRdb.existe(donneesSaisies);
      } catch (e) {
        deja = null;
      }
      if (deja === true) {
        var nomEcole = (donneesSaisies.identification &&
                       donneesSaisies.identification.nom_ecole) ||
                       global.RRdb.codeEcole(donneesSaisies);
        var remplacer = confirm(
          "⚠ RAPPORT DÉJÀ SOUMIS\n\n" +
          "Un rapport de rentrée a déjà été déposé pour l'école\n" +
          "« " + nomEcole + " ».\n\n" +
          "OK     → remplacer le rapport déjà enregistré (mise à jour + PDF)\n" +
          "Annuler → abandonner la soumission (aucun envoi, aucun PDF)"
        );
        if (!remplacer) {
          if (page.annule) {
            page.annule("Soumission annulée : un rapport a déjà été soumis " +
                        "pour cette école. Rien n'a été envoyé et aucun PDF " +
                        "n'a été généré.");
          }
          return false;
        }
      }
    }

    /* 2. Enregistrement serveur (ou file d'attente hors-ligne) */
    page.progres("Enregistrement de la soumission…", 5);
    var res = await global.RRdb.enregistrer(donneesSaisies);

    /* 3. PDF officiel généré dans le navigateur — toujours, même hors-ligne */
    var ctx = R.buildContext(donneesSaisies, { id: res.ref });
    page.apercuVisible();
    var pages = R.renderPreview(page.apercu, ctx);

    var nom = await R.pdf.download(pages, ctx, function (i, n) {
      page.progres("Génération du PDF officiel — page " + i + " / " + n + "…",
                   10 + Math.round(i / n * 90));
    });

    page.succes(res, nom, ctx);
    return true;
  }

  /**
   * Réaffiche les listes déroulantes ouvertes après un changement des
   * listes depuis l'espace Inspection (ajout / suppression d'une école
   * ou d'un CODEC). Les valeurs déjà saisies restent en place.
   */
  function rafraichirCombos() {
    var wraps = conteneur.querySelectorAll(".combo");
    for (var i = 0; i < wraps.length; i++) {
      var input = wraps[i].querySelector("input");
      var ul = wraps[i].querySelector(".combo-liste");
      if (input && ul && !ul.hidden) { afficherCombo(input); }
    }
  }

  /* -----------------------------------------------------------------------
     API PUBLIQUE
     ----------------------------------------------------------------------- */
  global.RRform = {
    construire: construire,
    rafraichirCombos: rafraichirCombos,
    remplir: remplir,
    collecter: collecter,
    valider: valider,
    soumettre: soumettre,
    chargerBrouillon: chargerBrouillon,
    sauverBrouillon: sauverBrouillon,
    setPath: setPath,
    getPath: getPath
  };

}(window));
