/* =========================================================================
   xlsx-export.js — Export XLSX de l'Espace Inspection (SheetJS local)
   -------------------------------------------------------------------------
   Construit le classeur officiel élémentaire de 11 feuilles à partir des
   rapports soumis :

     1. COURS ET EFFECTIFS
     2. SITUATION HANDICAPE
     3. ELEVES SANS EXTRAIT
     4. TYPE DE CLASSE
     5. PERSONNELS ENSEIGNANT
     6. LISTE PERSONNELS
     7. LISTE PERSONNELS MALADE
     8. LISTE PERSONNELS SUPPLEANTS
     9. OUVRAGES ET ACTIVITES ANNEXES
    10. MOBILIERS ET EQUIPEMENTS
    11. MANUELS ET MATERIELS DIDACTIQUE

   Les en-têtes, fusions et largeurs sont ceux du fichier officiel
   ELEMENTAIRES RG.xlsx (voir assets/js/xlsx-modele.js). La police,
   les alignements et les bordures reprennent aussi le modèle :
   Times New Roman 11/16 pour les synthèses, Arial pour les noms
   d'école, Calibri 11/14 pour les listes nominatives. Les formules du
   modèle sont recalculées en JavaScript : les valeurs sont écrites comme
   des nombres, somables dans Excel.

   Les feuilles « une ligne par école » sont triées par commune puis par
   nom d'école, avec une ligne « Total Commune … » après chaque groupe et
   une ligne « TOTAL IEF ». Les 3 feuilles de listes nominatives ne
   comportent pas de sous-totaux : une ligne par personne.

   Aucun CDN : SheetJS est vendorisé dans assets/vendor/xlsx.full.min.js.
   ========================================================================= */
(function (global) {
  "use strict";

  var R = global.RR;
  var CFG = global.RR_CONFIG || {};
  var M = global.RR_MODELE || {};

  /* --------------------------------------------------------------------
     Utilitaires
     -------------------------------------------------------------------- */

  /** ISO (2026-09-14T10:20:00+00:00) → jj/mm/aaaa ; vide → "". */
  function dateFr(v) {
    if (v === null || v === undefined || v === "") { return ""; }
    var s = String(v);
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) { return m[3] + "/" + m[2] + "/" + m[1]; }
    return s;
  }

  /** Comparaison sans accents ni casse (appariement des titres de manuels). */
  function norm(s) {
    var t = (s === null || s === undefined) ? "" : String(s);
    if (t.normalize) { t = t.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
    return t.replace(/[\u2018\u2019`\u00b4]/g, "'")
            .toLowerCase().replace(/\s+/g, " ").trim();
  }

  /** Ligne de n cellules vides. */
  function rangee(n) {
    var a = [];
    for (var i = 0; i < n; i++) { a.push(""); }
    return a;
  }

  /** [r0,c0,r1,c1] → objet de fusion attendu par SheetJS. */
  function versFusions(tab) {
    return (tab || []).map(function (m) {
      return { s: { r: m[0], c: m[1] }, e: { r: m[2], c: m[3] } };
    });
  }

  /* --------------------------------------------------------------------
     Mise en forme (xlsx-js-style) : alignement, police et bordures du
     modèle officiel.
     -------------------------------------------------------------------- */
  function bordure(style) {
    var c = { rgb: "000000" };
    return {
      left:   { style: style, color: c },
      right:  { style: style, color: c },
      top:    { style: style, color: c },
      bottom: { style: style, color: c }
    };
  }

  function styleEntete(groupe) {
    return {
      font: {
        name: "Times New Roman", sz: groupe ? 16 : 11,
        bold: true, italic: true, color: { rgb: "000000" }
      },
      alignment: { horizontal: "center", vertical: "center", wrapText: true },
      border: bordure("medium")
    };
  }

  function styleListeEntete() {
    return {
      font: {
        name: "Calibri", sz: 14, bold: true, color: { rgb: "000000" }
      },
      alignment: { horizontal: "center", vertical: "center", wrapText: true },
      border: bordure("medium")
    };
  }

  function styleDonnee(opts) {
    var s = {
      font: {
        name: opts.list ? "Calibri" : "Times New Roman",
        sz: 11, bold: !!opts.bold, color: { rgb: "000000" }
      },
      alignment: { vertical: "center" },
      border: bordure("thin")
    };
    if (opts.school) {
      s.font.name = opts.list ? "Calibri" : (opts.schoolFont || "Arial");
      s.font.sz = opts.list ? 11 : 12;
      s.font.bold = true;
      s.alignment.horizontal = "left";
    } else if (opts.year) {
      s.font.name = opts.yearFont || "Arial";
      s.font.sz = 12;
      s.font.bold = true;
    } else if (opts.status) {
      s.font.name = "Arial";
      s.font.sz = 9;
      s.alignment.horizontal = "center";
    } else if (opts.center) {
      s.alignment.horizontal = "center";
    }
    return s;
  }

  function appliquerStyles(XLSX, ws, opts) {
    if (!ws || !ws["!ref"]) { return; }
    var range = XLSX.utils.decode_range(ws["!ref"]);
    var headerRows = opts.headerRows || 0;
    var merges = opts.merges || [];
    var kind = opts.kind || "model";
    var statusCol = (opts.statusCol === undefined) ? -1 : opts.statusCol;
    var yearCol = (opts.yearCol === undefined) ? -1 : opts.yearCol;
    var schoolFont = opts.schoolFont || "Arial";
    var yearFont = opts.yearFont || "Arial";

    for (var r = 0; r <= range.e.r; r++) {
      var label = "";
      if (r >= headerRows && opts.aoa && opts.aoa[r]) {
        label = String(opts.aoa[r][1] || "");
      }
      var total = /^(Total|TOTAL)/.test(label);

      for (var c = 0; c <= range.e.c; c++) {
        var addr = XLSX.utils.encode_cell({ r: r, c: c });
        var cell = ws[addr];
        if (!cell) { cell = ws[addr] = { t: "s", v: "" }; }

        var style;
        if (r < headerRows) {
          if (kind === "list") {
            style = styleListeEntete();
          } else {
            var groupe = false;
            if (r === 0) {
              for (var i = 0; i < merges.length; i++) {
                var m = merges[i];
                if (m.s.r === r && m.s.c === c && m.e.c > m.s.c) {
                  groupe = true;
                  break;
                }
              }
            }
            style = styleEntete(groupe);
          }
        } else if (kind === "list") {
          style = styleDonnee({
            list: true,
            school: c === 3,
            center: [0, 1, 2, 6, 7, 9, 13, 14, 15, 16].indexOf(c) !== -1,
            bold: total
          });
        } else if (c === yearCol) {
          style = styleDonnee({ year: true, yearFont: yearFont, bold: total });
        } else if (c === statusCol) {
          style = styleDonnee({ status: true, bold: total });
        } else {
          style = styleDonnee({
            school: c === 1,
            schoolFont: schoolFont,
            center: c === 0,
            bold: total
          });
        }
        cell.s = style;
      }
    }
  }

  /** Feuille à partir d'un tableau de tableaux + largeurs + fusions. */
  function feuille(XLSX, aoa, largeurs, merges, opts) {
    var ws = XLSX.utils.aoa_to_sheet(aoa);
    if (largeurs && largeurs.length) {
      ws["!cols"] = largeurs.map(function (w) {
        return { wch: (w === null || w === undefined) ? 8.43 : w };
      });
    }
    if (merges && merges.length) { ws["!merges"] = merges; }
    opts = opts || {};
    appliquerStyles(XLSX, ws, {
      headerRows: opts.headerRows || 0,
      kind: opts.kind || "model",
      statusCol: opts.statusCol,
      yearCol: opts.yearCol,
      schoolFont: opts.schoolFont,
      yearFont: opts.yearFont,
      merges: merges || [],
      aoa: aoa
    });
    return ws;
  }

  /** Feuille du modèle : en-têtes du fichier officiel puis lignes de données. */
  function modeleFeuille(modele, lignes) {
    var aoa = (modele.entetes || []).map(function (r) { return r.slice(); });
    (lignes || []).forEach(function (r) { aoa.push(r); });
    return {
      aoa: aoa,
      largeurs: modele.largeurs,
      merges: versFusions(modele.merges),
      headerRows: (modele.entetes || []).length,
      kind: "model",
      statusCol: (modele.entetes && modele.entetes[0])
        ? modele.entetes[0].indexOf("Statut") : -1,
      yearCol: (modele.entetes && modele.entetes[0])
        ? modele.entetes[0].indexOf("Année de création") : -1
    };
  }

  function annee(v) {
    var s = (v === null || v === undefined) ? "" : String(v).trim();
    if (!s || s === "—" || s === "-") { return ""; }
    var m = s.match(/(\d{4})/);
    return m ? Number(m[1]) : s;
  }

  function statutAbbr(v) {
    var s = String(v || "").toUpperCase().trim();
    if (s === "PUBLIC") { return "Pu"; }
    if (s === "PRIVÉ" || s === "PRIVE") { return "Pr"; }
    if (s === "COMMUNAUTAIRE") { return "COM"; }
    return (!s || s === "—") ? "" : v;
  }

  /* --------------------------------------------------------------------
     Regroupement par commune (sous-totaux)
     -------------------------------------------------------------------- */

  function cleCommune(x) {
    var c = (x && x.a && x.a.commune) || "";
    c = String(c).trim().toUpperCase();
    if (!c || c === "—" || c === "-" || c === "0") { return "SANS COMMUNE"; }
    return c;
  }

  /** Écoles triées par commune, puis par nom. */
  function trier(ctxs) {
    return (ctxs || []).slice().sort(function (a, b) {
      var ca = cleCommune(a), cb = cleCommune(b);
      if (ca !== cb) {
        if (ca === "SANS COMMUNE") { return 1; }
        if (cb === "SANS COMMUNE") { return -1; }
        return ca < cb ? -1 : 1;
      }
      var na = String((a.meta && a.meta.ecole) || "");
      var nb = String((b.meta && b.meta.ecole) || "");
      return na < nb ? -1 : na > nb ? 1 : 0;
    });
  }

  /** Découpe en groupes contigus de même commune (ctxs déjà triés). */
  function grouper(ctxs) {
    var out = [], index = {};
    ctxs.forEach(function (x) {
      var c = cleCommune(x);
      if (!index[c]) { index[c] = { commune: c, ecoles: [] }; out.push(index[c]); }
      index[c].ecoles.push(x);
    });
    return out;
  }

  /**
   * Ligne de sous-total : colonne B = libellé, colonnes numériques sommées
   * (une colonne entièrement vide reste vide : on n'invente pas de 0).
   */
  function ligneSomme(lignes, debutSomme, nbColonnes, libelle) {
    var out = rangee(nbColonnes);
    out[1] = libelle;
    for (var c = debutSomme; c < nbColonnes; c++) {
      var somme = 0, vu = false;
      for (var i = 0; i < lignes.length; i++) {
        var v = lignes[i][c];
        if (typeof v === "number" && !isNaN(v)) { somme += v; vu = true; }
      }
      if (vu) { out[c] = somme; }
    }
    return out;
  }

  /**
   * Corps d'une feuille « une ligne par école » : écoles groupées par
   * commune, ligne « Total Commune … » après chaque groupe, puis
   * « TOTAL IEF ».
   */
  function corpsGroupe(ctxs, debutSomme, nbColonnes, fabrique) {
    var aoa = [], toutes = [];
    grouper(trier(ctxs)).forEach(function (g) {
      var n = 0;
      var lignes = g.ecoles.map(function (x) { n += 1; return fabrique(x, n); });
      toutes = toutes.concat(lignes);
      aoa = aoa.concat(lignes);
      var total = ligneSomme(lignes, debutSomme, nbColonnes,
                             "Total Commune " + g.commune);
      total[0] = lignes.length;
      aoa.push(total);
    });
    var general = ligneSomme(toutes, debutSomme, nbColonnes, "TOTAL IEF");
    general[0] = toutes.length;
    aoa.push(general);
    return aoa;
  }

  function baseEcole(x, n, nbColonnes) {
    var l = rangee(nbColonnes);
    l[0] = n;
    l[1] = x.meta.ecole;
    return l;
  }

  /* --------------------------------------------------------------------
     1. COURS ET EFFECTIFS — 7 blocs de 16 colonnes :
        Nombre Classe + EFFECTIFS + PASSANT + REDOUBLANTS +
        TRANSFERTS ENTRANTS + TRANSFERTS SORTANTS (G / F / T).
     -------------------------------------------------------------------- */
  var COLS_BLOC_EFF = 16;

  function ligneCours(x, n) {
    var md = M.cours;
    var l = baseEcole(x, n, md.nb_colonnes);
    l[2] = annee(x.a.date_creation);
    l[3] = statutAbbr(x.a.statut);

    var niveaux = (x.effectifs || []).concat([x.effectifs_total || {}]);
    niveaux.forEach(function (r, i) {
      var b = 4 + i * COLS_BLOC_EFF;
      l[b]      = r.nb_classes || 0;
      l[b + 1]  = r.eff_g || 0;
      l[b + 2]  = r.eff_f || 0;
      l[b + 3]  = r.eff_t || 0;
      l[b + 4]  = r.pass_g || 0;
      l[b + 5]  = r.pass_f || 0;
      l[b + 6]  = r.pass_t || 0;
      l[b + 7]  = r.red_g || 0;
      l[b + 8]  = r.red_f || 0;
      l[b + 9]  = r.red_t || 0;
      l[b + 10] = r.te_g || 0;
      l[b + 11] = r.te_f || 0;
      l[b + 12] = r.te_t || 0;
      l[b + 13] = r.ts_g || 0;
      l[b + 14] = r.ts_f || 0;
      l[b + 15] = r.ts_t || 0;
    });
    return l;
  }

  function feuilleCours(ctxs) {
    var md = M.cours;
    return modeleFeuille(md,
      corpsGroupe(ctxs, 4, md.nb_colonnes, ligneCours));
  }

  /* --------------------------------------------------------------------
     2. SITUATION HANDICAPE — 7 blocs de 24 colonnes :
        8 catégories × G / F / T.
     -------------------------------------------------------------------- */
  var HAND_PREFIXES = ["mot", "nv", "mv", "sd", "me", "di", "aut", "poly"];

  function ligneHandicape(x, n) {
    var md = M.handicape;
    var l = baseEcole(x, n, md.nb_colonnes);
    l[2] = annee(x.a.date_creation);
    l[3] = statutAbbr(x.a.statut);

    var niveaux = (x.handicaps || []).concat([x.handicaps_total || {}]);
    niveaux.forEach(function (r, i) {
      var b = 4 + i * 24;
      HAND_PREFIXES.forEach(function (pre, j) {
        var c = b + j * 3;
        l[c]     = r[pre + "_g"] || 0;
        l[c + 1] = r[pre + "_f"] || 0;
        l[c + 2] = r[pre + "_t"] || 0;
      });
    });
    return l;
  }

  function feuilleHandicape(ctxs) {
    var md = M.handicape;
    return modeleFeuille(md,
      corpsGroupe(ctxs, 4, md.nb_colonnes, ligneHandicape));
  }

  /* --------------------------------------------------------------------
     3. ELEVES SANS EXTRAIT — 7 blocs de 3 colonnes (CI → CM2 + TOTAL).
     -------------------------------------------------------------------- */
  function ligneSansEtat(x, n) {
    var md = M.sans_etat;
    var l = baseEcole(x, n, md.nb_colonnes);
    l[2] = annee(x.a.date_creation);
    l[3] = statutAbbr(x.a.statut);

    var niveaux = (x.effectifs || []).concat([x.effectifs_total || {}]);
    niveaux.forEach(function (r, i) {
      var b = 4 + i * 3;
      l[b]     = r.sans_etat_g || 0;
      l[b + 1] = r.sans_etat_f || 0;
      l[b + 2] = r.sans_etat_t || 0;
    });
    return l;
  }

  function feuilleSansEtat(ctxs) {
    var md = M.sans_etat;
    return modeleFeuille(md,
      corpsGroupe(ctxs, 4, md.nb_colonnes, ligneSansEtat));
  }

  /* --------------------------------------------------------------------
     4. TYPE DE CLASSE — indices 0-based :
        0 N° | 1 Etablissement | 2 Nombre de classes | 3 CL simples |
        4 CMG | 5 CDF | 6-11 CLASSES SIMPLES |
        12-26 CLASSES MULTIGRADES | 27-32 CLASSES DOUBLE FLUX |
        33-50 effectifs classes simples (non collectés) |
        51-53 total effectifs classes simples (non collecté) |
        54-143 effectifs CMG (GP1/GP2 G/F/T) |
        144-146 total CMG | 147-164 effectifs CDF G/F/T |
        165-167 total CDF | 168-170 TOTAL GENERAL ECOLE
     -------------------------------------------------------------------- */
  var TC_MULTIGRADE = 12;
  var TC_DOUBLEFLUX = 27;
  var TC_EFF_CMG = 54;
  var TC_TOT_CMG = 144;
  var TC_EFF_CDF = 147;
  var TC_TOT_CDF = 165;
  var TC_TOT_G = 168, TC_TOT_F = 169, TC_TOT_T = 170;

  function indexerPar(liste, cle) {
    var map = {};
    (liste || []).forEach(function (item) {
      if (item && item[cle] !== undefined && item[cle] !== null) {
        map[String(item[cle]).toUpperCase()] = item;
      }
    });
    return map;
  }

  function ligneTypeClasse(x, n) {
    var md = M.type_classe;
    var l = rangee(md.nb_colonnes);
    l[0] = n;
    l[1] = x.meta.ecole;

    l[2] = x.b.nb_classes_simples + x.b.nb_cmg + x.b.nb_cdf;
    l[3] = x.b.nb_classes_simples;
    l[4] = x.b.nb_cmg;
    l[5] = x.b.nb_cdf;

    var mgParCombo = indexerPar(x.multigrades, "combinaison");
    var dfParNiveau = indexerPar(x.double_flux, "niveau");

    var combos = md.entetes[1].slice(TC_MULTIGRADE, TC_MULTIGRADE + 15);
    combos.forEach(function (label, i) {
      var m = mgParCombo[String(label).toUpperCase()];
      if (!m) { return; }
      l[TC_MULTIGRADE + i] = m.nb_classes;
      var base = TC_EFF_CMG + i * 6;
      l[base]     = m.gp1_g;
      l[base + 1] = m.gp1_f;
      l[base + 2] = m.gp1_t;
      l[base + 3] = m.gp2_g;
      l[base + 4] = m.gp2_f;
      l[base + 5] = m.gp2_t;
    });

    var niveaux = md.entetes[1].slice(TC_DOUBLEFLUX, TC_DOUBLEFLUX + 6);
    niveaux.forEach(function (label, i) {
      var d = dfParNiveau[String(label).toUpperCase()];
      if (!d) { return; }
      l[TC_DOUBLEFLUX + i] = d.nb_classes;
      var base = TC_EFF_CDF + i * 3;
      l[base]     = d.g;
      l[base + 1] = d.f;
      l[base + 2] = d.t;
    });

    var tm = x.multigrades_total || {};
    l[TC_TOT_CMG]     = tm.gp12_g || 0;
    l[TC_TOT_CMG + 1] = tm.gp12_f || 0;
    l[TC_TOT_CMG + 2] = tm.gp12_t || 0;

    var cdfG = 0, cdfF = 0, cdfT = 0;
    (x.double_flux || []).forEach(function (d) {
      cdfG += d.g || 0;
      cdfF += d.f || 0;
      cdfT += d.t || 0;
    });
    l[TC_TOT_CDF]     = cdfG;
    l[TC_TOT_CDF + 1] = cdfF;
    l[TC_TOT_CDF + 2] = cdfT;

    l[TC_TOT_G] = x.effectifs_total.eff_g;
    l[TC_TOT_F] = x.effectifs_total.eff_f;
    l[TC_TOT_T] = x.effectifs_total.eff_t;
    return l;
  }

  function feuilleTypeClasse(ctxs) {
    var md = M.type_classe;
    return modeleFeuille(md,
      corpsGroupe(ctxs, 2, md.nb_colonnes, ligneTypeClasse));
  }

  /* --------------------------------------------------------------------
     5. PERSONNELS ENSEIGNANT — 5 groupes de 9 colonnes (FR / AR / ANG
        × H / F / T) à partir de la colonne 4, puis directeurs et
        personnels non titulaires.
     -------------------------------------------------------------------- */
  function drapeau(v) {
    var s = String(v || "").toUpperCase();
    if (s === "OUI") { return 1; }
    if (s === "NON") { return 0; }
    return "";
  }

  function drapeauStatut(v, attendu) {
    var s = norm(v);
    if (!s || s === "—") { return ""; }
    return s === norm(attendu) ? 1 : 0;
  }

  function lignePersonnel(x, n) {
    var md = M.personnel;
    var l = rangee(md.nb_colonnes);
    var rf = x.recap_fr || {};
    var ra = x.recap_ar || {};
    var re = x.recap_en || {};

    l[0] = n;
    l[1] = x.meta.ecole;
    l[2] = statutAbbr(x.a.statut);
    l[3] = x.b.nb_cours;

    /* INSTITUTEURS : Français, Arabe, Anglais. */
    l[4] = rf.inst_h;  l[5] = rf.inst_f;  l[6] = l[4] + l[5];
    l[7] = ra.arabe_inst_h; l[8] = ra.arabe_inst_f; l[9] = l[7] + l[8];
    l[10] = re.anglais_inst_h; l[11] = re.anglais_inst_f;
    l[12] = l[10] + l[11];

    /* INSTITUTEURS ADJOINTS. */
    l[13] = rf.inst_adj_h; l[14] = rf.inst_adj_f; l[15] = l[13] + l[14];
    l[16] = ra.arabe_inst_adj_h; l[17] = ra.arabe_inst_adj_f;
    l[18] = l[16] + l[17];
    l[19] = re.anglais_inst_adj_h; l[20] = re.anglais_inst_adj_f;
    l[21] = l[19] + l[20];

    /* MAITRES CONTRACTUELS. */
    l[22] = rf.mc_h; l[23] = rf.mc_f; l[24] = l[22] + l[23];
    l[25] = ra.arabe_mc_h; l[26] = ra.arabe_mc_f; l[27] = l[25] + l[26];
    l[28] = re.anglais_mc_h; l[29] = re.anglais_mc_f; l[30] = l[28] + l[29];

    /* TOTAL PERSONNEL (mêmes formules que le modèle). */
    l[40] = l[4] + l[13] + l[22];
    l[41] = l[5] + l[14] + l[23];
    l[42] = l[40] + l[41];
    l[43] = l[7] + l[16] + l[25];
    l[44] = l[8] + l[17] + l[26];
    l[45] = l[43] + l[44];
    l[46] = l[10] + l[19] + l[28];
    l[47] = l[11] + l[20] + l[29];
    l[48] = l[46] + l[47];

    /* DIRECTEURS : colonnes 51 à 58. */
    l[51] = drapeau(x.d.position);
    l[52] = drapeau(x.d.decharge);
    l[53] = drapeauStatut(x.d.statut_directeur, "TITULAIRE");
    l[54] = drapeauStatut(x.d.statut_directeur, "INTÉRIMAIRE");

    /* PERSONNELS NON TITULAIRES. */
    l[59] = (x.suppleants || []).length;
    l[60] = (x.malades || []).length;
    return l;
  }

  function feuillePersonnel(ctxs) {
    var md = M.personnel;
    return modeleFeuille(md,
      corpsGroupe(ctxs, 3, md.nb_colonnes, lignePersonnel));
  }

  /* --------------------------------------------------------------------
     6-8. LISTES NOMINATIVES — une ligne par personne, sans sous-total.
     -------------------------------------------------------------------- */
  function lignePersonne(x, p, n, fonctionDefaut) {
    return [
      n,
      (x.a.commune && x.a.commune !== "—") ? x.a.commune : "",
      (x.a.codec && x.a.codec !== "—") ? x.a.codec : "",
      x.meta.ecole,
      p.prenom,
      p.nom,
      p.sexe || "",
      p.grade,
      p.matricule,
      p.fonction || fonctionDefaut,
      p.discipline,
      p.diplome_acad,
      p.diplome_prof,
      dateFr(p.date_entree),
      dateFr(p.date_affectation),
      p.cours_tenu,
      p.contact
    ];
  }

  function feuilleListe(ctxs, cle, fonctionDefaut, modele) {
    var aoa = (modele.entetes || []).map(function (r) { return r.slice(); });
    var n = 0;
    trier(ctxs).forEach(function (x) {
      (x[cle] || []).forEach(function (p) {
        n += 1;
        aoa.push(lignePersonne(x, p, n, fonctionDefaut));
      });
    });
    return {
      aoa: aoa, largeurs: modele.largeurs, merges: [],
      headerRows: 1, kind: "list"
    };
  }

  function feuilleListeEnseignants(ctxs) {
    return feuilleListe(ctxs, "personnel", "ENSEIGNANT", M.liste_enseignant);
  }

  function feuilleListeMalades(ctxs) {
    return feuilleListe(ctxs, "malades", "MALADE / CONGÉ", M.liste_malade);
  }

  function feuilleListeSuppleants(ctxs) {
    return feuilleListe(ctxs, "suppleants", "SUPPLÉANT", M.liste_suppleant);
  }

  /* --------------------------------------------------------------------
     9. OUVRAGES ET ACTIVITES ANNEXES — 27 colonnes.
     -------------------------------------------------------------------- */
  function ligneOuvrages(x, n) {
    var md = M.ouvrages;
    var l = rangee(md.nb_colonnes);
    var c = x.c, e = x.e, f = x.f;
    l[0] = n;
    l[1] = x.meta.ecole;
    l[2] = c.salles_totale;
    l[3] = c.salles_utilisees;
    l[4] = c.salles_non_utilisees;
    l[5] = c.abris_provisoires;
    l[6] = c.a_rehabiliter;
    l[7] = e.nb_cabines;
    l[8] = e.cabines_fonctionnelles;
    l[9] = e.cabines_non_fonctionnelles;
    l[10] = e.nb_robinets;
    l[11] = e.puits;
    l[14] = e.senelec;
    l[15] = e.plaques_solaires;
    l[16] = e.bureau;
    l[17] = e.magasin;
    l[18] = e.cloture;
    l[19] = e.cuisine;
    l[20] = f.cantine;
    l[21] = f.cooperative;
    l[22] = f.jardin;
    l[23] = f.mallette_pedagogique;
    l[24] = f.bibliotheque;
    l[25] = f.terrain_sport;
    l[26] = f.boite_pharmacie;
    return l;
  }

  function feuilleOuvrages(ctxs) {
    var md = M.ouvrages;
    var resultat = modeleFeuille(md,
      corpsGroupe(ctxs, 2, md.nb_colonnes, ligneOuvrages));
    resultat.schoolFont = "Times New Roman";
    return resultat;
  }

  /* --------------------------------------------------------------------
     10. MOBILIERS ET EQUIPEMENTS — 10 blocs de 4 colonnes
         (Bon / À réparer / Total / Déficit) à partir de la colonne 2.
         « Total » = Bon + À réparer. La ligne « Autres » du formulaire
         n'a pas de colonne dans le modèle : elle est ignorée.
     -------------------------------------------------------------------- */
  var MOB_BLOCS = 10;

  function ligneMobilier(x, n) {
    var md = M.mobilier;
    var l = rangee(md.nb_colonnes);
    l[0] = n;
    l[1] = x.meta.ecole;
    for (var b = 0; b < MOB_BLOCS; b++) {
      var m = (x.mobilier || [])[b] ||
              { bon: 0, a_reparer: 0, total: 0, defecat: 0 };
      var base = 2 + b * 4;
      l[base] = m.bon;
      l[base + 1] = m.a_reparer;
      l[base + 2] = (m.total > 0 ? m.total : (m.bon + m.a_reparer));
      l[base + 3] = m.defecat;
    }
    return l;
  }

  function feuilleMobilier(ctxs) {
    var md = M.mobilier;
    var resultat = modeleFeuille(md,
      corpsGroupe(ctxs, 2, md.nb_colonnes, ligneMobilier));
    resultat.schoolFont = "Times New Roman";
    return resultat;
  }

  /* --------------------------------------------------------------------
     11. MANUELS ET MATERIELS DIDACTIQUE — 44 colonnes :
        0 N° | 1 Etablissement | 2 Année de création | 3 Statut |
        4-29 26 colonnes de manuels | 30-43 14 désignations de matériel.
     -------------------------------------------------------------------- */
  var MANUELS_SOMME = {
    "4": ["Mathematiques CI"],
    "5": ["Langue et communication CI"],
    "6": ["Mathematiques CP"],
    "7": ["Langue et communication CP"],
    "8": ["Guide Mathematiques CI", "Guide Mathematiques CP"],
    "9": ["Guide L C CI", "Guide L C CP"],
    "25": ["Guide Mathematiques CM"],
    "26": ["Guide L C CM"],
    "27": ["Guide Decouverte du monde CM"],
    "28": ["Guide revise 1ere etape", "Guide revise 2eme etape"]
  };

  var MANUELS_PARTAGE = [
    { src: "Mathematiques CM", cols: [19, 21] },
    { src: "Langue et communication CM", cols: [20, 22] },
    { src: "Decouvertte du monde CM", cols: [23, 24] }
  ];

  var MAT_DEBUT = 30;

  function ligneManuels(x, n) {
    var md = M.manuels;
    var l = rangee(md.nb_colonnes);
    l[0] = n;
    l[1] = x.meta.ecole;
    l[2] = annee(x.a.date_creation);
    l[3] = statutAbbr(x.a.statut);

    var q = {}, qm = {};
    (x.manuels || []).forEach(function (it) { q[norm(it.titre)] = it.quantite; });
    (x.materiel || []).forEach(function (it) { qm[norm(it.titre)] = it.quantite; });

    Object.keys(MANUELS_SOMME).forEach(function (c) {
      var somme = 0, vu = false;
      MANUELS_SOMME[c].forEach(function (t) {
        var v = q[norm(t)];
        if (v !== undefined) { somme += v; vu = true; }
      });
      if (vu) { l[Number(c)] = somme; }
    });

    MANUELS_PARTAGE.forEach(function (p) {
      var v = q[norm(p.src)];
      if (v === undefined) { return; }
      var premier = Math.ceil(v / 2);
      l[p.cols[0]] = premier;
      l[p.cols[1]] = v - premier;
    });

    for (var c = MAT_DEBUT; c < md.nb_colonnes; c++) {
      var v = qm[norm(md.entetes[0][c])];
      if (v !== undefined) { l[c] = v; }
    }
    return l;
  }

  function feuilleManuels(ctxs) {
    var md = M.manuels;
    var resultat = modeleFeuille(md,
      corpsGroupe(ctxs, 4, md.nb_colonnes, ligneManuels));
    resultat.schoolFont = "Times New Roman";
    resultat.yearFont = "Times New Roman";
    return resultat;
  }

  /* --------------------------------------------------------------------
     Construction du classeur complet
     -------------------------------------------------------------------- */
  function creer(lignes) {
    var XLSX = global.XLSX;
    if (!XLSX) { throw new Error("Librairie XLSX absente"); }
    if (!M.cours || !M.handicape || !M.type_classe || !M.mobilier) {
      throw new Error("En-têtes du modèle absents (assets/js/xlsx-modele.js)");
    }

    var ctxs = (lignes || []).map(function (l) {
      return R.buildContext(l.donnees, {
        id: l.ecole_code,
        annee: l.annee || CFG.ANNEE,
        soumission: l.maj_le
      });
    });
    if (!ctxs.length) { throw new Error("Aucun rapport à exporter"); }
    ctxs = trier(ctxs);

    var wb = XLSX.utils.book_new();
    function ajouter(nom, resultat) {
      XLSX.utils.book_append_sheet(wb,
        feuille(XLSX, resultat.aoa, resultat.largeurs, resultat.merges, {
          headerRows: resultat.headerRows,
          kind: resultat.kind,
          statusCol: resultat.statusCol,
          yearCol: resultat.yearCol,
          schoolFont: resultat.schoolFont,
          yearFont: resultat.yearFont
        }),
        nom);
    }

    ajouter(M.cours.nom, feuilleCours(ctxs));
    ajouter(M.handicape.nom, feuilleHandicape(ctxs));
    ajouter(M.sans_etat.nom, feuilleSansEtat(ctxs));
    ajouter(M.type_classe.nom, feuilleTypeClasse(ctxs));
    ajouter(M.personnel.nom, feuillePersonnel(ctxs));
    ajouter(M.liste_enseignant.nom, feuilleListeEnseignants(ctxs));
    ajouter(M.liste_malade.nom, feuilleListeMalades(ctxs));
    ajouter(M.liste_suppleant.nom, feuilleListeSuppleants(ctxs));
    ajouter(M.ouvrages.nom, feuilleOuvrages(ctxs));
    ajouter(M.mobilier.nom, feuilleMobilier(ctxs));
    ajouter(M.manuels.nom, feuilleManuels(ctxs));

    var anneeCfg = String(CFG.ANNEE || "2026/2027").replace("/", "-");
    var nom = "Rapport_Rentree_" + anneeCfg + ".xlsx";
    XLSX.writeFile(wb, nom);
    return nom;
  }

  global.RR = global.RR || {};
  global.RR.xlsx = { creer: creer };

}(window));
