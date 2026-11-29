/* =========================================================================
   tableau-bord.js — Tableau de bord global
   Préscolaire (rapport général uniquement) + élémentaire + moyen & secondaire.
   Données lues dans la table `rapports` (aucune migration Supabase).
   Accès réservé à la session de l'Espace Inspection.
   ========================================================================= */
(function (global) {
  "use strict";

  var CFG = global.RR_CONFIG || {};

  var C = {
    garcons: "#2f6fb0",
    filles: "#d4708a",
    filles2: "#b65b7c",
    piste: "#e8edf4",
    bleu: "#1f4e79",
    vert: "#1e7a3c",
    orange: "#b26a00"
  };

  var ONGLETS = [
    { id: "global",      nom: "Vue globale" },
    { id: "prescolaire", nom: "Préscolaire" },
    { id: "elementaire", nom: "Élémentaire" },
    { id: "moyen",       nom: "Moyen / Collège" },
    { id: "secondaire",  nom: "Secondaire / Lycée" }
  ];

  var LIB_CYCLE = {
    global: "Vue globale",
    prescolaire: "Préscolaire",
    elementaire: "Élémentaire",
    moyen: "Moyen",
    secondaire: "Secondaire"
  };

  var SOURCE = {
    prescolaire: "general-prescolaire",
    elementaire: "general-elementaire",
    moyen: "general-moyen",
    secondaire: "general-moyen"
  };

  var NIVEAUX = {
    prescolaire: ["P.S", "M.S", "G.S"],
    elementaire: ["CI", "CP", "CE1", "CE2", "CM1", "CM2"],
    moyen: ["6ème", "5ème", "4ème", "3ème"],
    secondaire: ["Seconde", "Première", "Terminale"]
  };

  var CLES_MOYEN = ["sixieme", "cinquieme", "quatrieme", "troisieme"];
  var CLES_SECONDAIRE = ["seconde", "premiere", "terminale"];

  var CAT_HAND = ["mot", "nv", "mv", "sd", "me", "di", "aut", "poly"];
  var CAT_HAND_MOYEN = ["moteurs", "malvoyants", "deficients_visuels",
                        "verbo_auditif"];

  var BAC_LABELS = {
    l1: "L1", l2: "L2", lp: "L'1", s1: "S1", s2: "S2"
  };

  var etat = {
    pret: false,
    actif: "global",
    records: [],
    rapports: {
      prescolaire: [], elementaire: [], moyen: []
    },
    erreurs: [],
    ignoresAnnee: 0,
    couverture: {
      prescolaire: null, elementaire: null, moyen: null
    },
    aCodec: false,
    aSections: false,
    aSeries: false
  };

  /* =======================================================================
     OUTILS
     ======================================================================= */
  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function dec(v) {
    if (v === null || v === undefined || v === "") { return 0; }
    var n = parseFloat(String(v).replace(/\s/g, "").replace(",", "."));
    return isNaN(n) ? 0 : n;
  }

  function num(v) {
    var n = dec(v);
    return n < 0 ? Math.ceil(n) : Math.floor(n);
  }

  function fmt(n) {
    n = Math.round(num(n));
    var s = String(Math.abs(n)), out = "", c = 0;
    for (var i = s.length - 1; i >= 0; i--) {
      out = s[i] + out;
      if (++c % 3 === 0 && i > 0) { out = " " + out; }
    }
    return (n < 0 ? "-" : "") + out;
  }

  function fmt1(n) {
    return String(Math.round(dec(n) * 10) / 10).replace(".", ",");
  }

  /** Pourcentage 0-100, ou null si le dénominateur est nul. */
  function pctVal(a, b) {
    b = num(b);
    return b > 0 ? Math.round(num(a) / b * 1000) / 10 : null;
  }

  function pctTxt(a, b) {
    var p = pctVal(a, b);
    return p === null ? "—" : fmt1(p) + " %";
  }

  function norm(s) {
    var t = String(s === null || s === undefined ? "" : s);
    if (t.normalize) {
      t = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    }
    return t.toLowerCase().replace(/\s+/g, " ").trim();
  }

  function normEcole(s) {
    return norm(s).replace(/[^a-z0-9]+/g, "");
  }

  function sexeCle(v) {
    var s = norm(v);
    if (/^(f|fem|feminin|feminine|fille|filles)$/.test(s)) { return "f"; }
    if (/^(m|h|masc|masculin|masculine|homme|garcon|garcons)$/.test(s)) {
      return "g";
    }
    return "";
  }

  function vide(v, dflt) {
    if (v === null || v === undefined || String(v).trim() === "" ||
        String(v).trim() === "—" || String(v).trim() === "-") {
      return dflt === undefined ? "" : dflt;
    }
    return String(v).trim();
  }

  function maj(v, dflt) {
    var s = vide(v, dflt || "");
    return s ? s.toUpperCase() : (dflt || "");
  }

  function add(a, b) {
    a.g += num(b && b.g);
    a.f += num(b && b.f);
    a.t += num(b && b.t);
  }

  function finaliser(o) {
    if (!o.t) { o.t = o.g + o.f; }
    return o;
  }

  function valeurSexe(o, s) {
    o = o || {};
    if (s === "g") { return num(o.g); }
    if (s === "f") { return num(o.f); }
    return num(o.t) || (num(o.g) + num(o.f));
  }

  function sexe() {
    var el = $("tb-sexe");
    return (el && el.value) || "tous";
  }

  function cleEtab(r) {
    return normEcole(r.nom) + "|" + norm(r.commune);
  }

  function compterSources(recs) {
    var vus = {}, n = 0;
    recs.forEach(function (r) {
      if (!vus[r.sourceId]) { vus[r.sourceId] = true; n++; }
    });
    return n;
  }

  function compterEtabs(recs) {
    var vus = {}, n = 0;
    recs.forEach(function (r) {
      var k = cleEtab(r);
      if (!vus[k]) { vus[k] = true; n++; }
    });
    return n;
  }

  function uniques(arr) {
    var vus = {}, out = [];
    (arr || []).forEach(function (v) {
      var s = vide(v);
      if (!s) { return; }
      var k = norm(s);
      if (!vus[k]) { vus[k] = true; out.push(s); }
    });
    out.sort(function (a, b) { return a.localeCompare(b, "fr"); });
    return out;
  }

  function message(classe, html) {
    var m = $("tb-msg");
    if (!m) { return; }
    m.className = "bandeau " + classe;
    m.innerHTML = html;
    m.style.display = "";
  }

  function progres(texte, p) {
    var zone = $("tb-progression");
    if (!zone) { return; }
    zone.classList.add("visible");
    if ($("tb-prog-texte")) { $("tb-prog-texte").textContent = texte; }
    if ($("tb-prog-barre")) {
      $("tb-prog-barre").style.width = Math.max(0, Math.min(100, p || 0)) + "%";
    }
  }

  function finProgres() {
    var zone = $("tb-progression");
    if (zone) { zone.classList.remove("visible"); }
  }

  function modele(type) {
    var m = (global.RR_MODELES || {})[type];
    if (!m || !m.buildContext) {
      throw new Error("Modèle du rapport indisponible : " + type);
    }
    return m;
  }

  function donneesDe(ligne) {
    var d = ligne && ligne.donnees;
    if (typeof d === "string") {
      try { d = JSON.parse(d); } catch (e) { d = {}; }
    }
    return (d && typeof d === "object") ? d : {};
  }

  function optsLigne(ligne) {
    return {
      id: ligne && ligne.ecole_code,
      annee: (ligne && ligne.annee) || CFG.ANNEE,
      soumission: ligne && ligne.maj_le
    };
  }

  function nomCtx(ctx, cycle, ligne) {
    var n = cycle === "moyen" || cycle === "secondaire"
      ? (ctx.ident && ctx.ident.nom_ecole)
      : (ctx.a && ctx.a.nom_ecole);
    n = vide(n);
    if (!n) { n = maj(ligne && ligne.ecole_nom); }
    return n || "—";
  }

  function baseRecord(ligne, cycle, o) {
    var code = String((ligne && ligne.ecole_code) || "");
    var nom = o.nom || "—";
    var sourceId = SOURCE[cycle] + "::" + (code || normEcole(nom));
    return {
      cycle: cycle,
      source: SOURCE[cycle],
      sourceId: sourceId,
      staffId: sourceId,
      rapportId: sourceId,
      code: code || "—",
      nom: nom,
      commune: o.commune || "SANS COMMUNE",
      statut: o.statut || "—",
      codec: o.codec || "",
      eleves: { g: 0, f: 0, t: 0 },
      enseignants: { g: 0, f: 0, t: 0 },
      handicaps: { g: 0, f: 0, t: 0 },
      classes: 0,
      sections: 0,
      series: [],
      niveaux: [],
      staffCat: [],
      exam: null,
      examSeries: []
    };
  }

  /* =======================================================================
     PERSONNEL / HANDICAPS
     ======================================================================= */
  function persListe(liste) {
    var o = { g: 0, f: 0, t: 0 };
    (liste || []).forEach(function (p) {
      var s = sexeCle(p && p.sexe);
      if (s === "f") { o.f++; } else if (s === "g") { o.g++; }
    });
    o.t = o.g + o.f;
    return o;
  }

  function recapsPersonnel(ctx, avecAnglais) {
    var out = [
      { r: ctx.recap_fr, p: "" },
      { r: ctx.recap_ar, p: "arabe_" }
    ];
    if (avecAnglais) { out.push({ r: ctx.recap_en, p: "anglais_" }); }
    return out;
  }

  function persRecap(ctx, avecAnglais) {
    var recaps = recapsPersonnel(ctx, avecAnglais);
    var roles = ["inst", "inst_adj", "mc"];
    var o = { g: 0, f: 0, t: 0 };
    recaps.forEach(function (x) {
      if (!x.r) { return; }
      roles.forEach(function (role) {
        o.g += num(x.r[x.p + role + "_h"]);
        o.f += num(x.r[x.p + role + "_f"]);
      });
    });
    o.t = o.g + o.f;
    return o;
  }

  function catsRecap(ctx, avecAnglais) {
    var recaps = recapsPersonnel(ctx, avecAnglais);
    var roles = [
      ["inst", "Instituteurs"],
      ["inst_adj", "Adjoints"],
      ["mc", "Maîtres contr."]
    ];
    return roles.map(function (role) {
      var o = { l: role[1], g: 0, f: 0 };
      recaps.forEach(function (x) {
        if (!x.r) { return; }
        o.g += num(x.r[x.p + role[0] + "_h"]);
        o.f += num(x.r[x.p + role[0] + "_f"]);
      });
      return o;
    });
  }

  function catsListe(liste) {
    var map = {}, ordre = ["Instituteurs", "Adjoints", "Maîtres contr.",
                           "Autres"];
    (liste || []).forEach(function (p) {
      var f = String((p && p.fonction) || "").toUpperCase();
      var l = /INSTIT/.test(f) ? "Instituteurs"
            : /ADJOINT/.test(f) ? "Adjoints"
            : /MA[IÎ]TRE/.test(f) ? "Maîtres contr." : "Autres";
      if (!map[l]) { map[l] = { l: l, g: 0, f: 0 }; }
      var s = sexeCle(p && p.sexe);
      if (s === "f") { map[l].f++; } else if (s === "g") { map[l].g++; }
    });
    return ordre.map(function (l) { return map[l]; })
      .filter(function (x) { return x && (x.g + x.f) > 0; });
  }

  function personnelMoyen(p) {
    p = p || {};
    var les = p.les || [];
    function cat(i) { return les[i] || {}; }
    var ens = {
      g: num(cat(1).h) + num(cat(2).h),
      f: num(cat(1).f) + num(cat(2).f),
      t: 0
    };
    ens.t = ens.g + ens.f;
    return { ens: ens };
  }

  function catsMoyen(p) {
    p = p || {};
    var les = p.les || [];
    var labels = ["Administratif", "Enseignants tit.", "Enseignants vac.",
                  "Technique", "Service"];
    return labels.map(function (l, i) {
      var x = les[i] || {};
      return { l: l, g: num(x.h), f: num(x.f) };
    });
  }

  function sommeHandicaps(obj, cles) {
    obj = obj || {};
    var o = { g: 0, f: 0, t: 0 };
    (cles || []).forEach(function (k) {
      o.g += num(obj[k + "_g"]);
      o.f += num(obj[k + "_f"]);
    });
    o.t = o.g + o.f;
    return o;
  }

  function handicapsMoyen(ctx, niveaux) {
    var inds = (ctx.vulnerables && ctx.vulnerables.indicateurs) || [];
    var o = { g: 0, f: 0, t: 0 };
    inds.forEach(function (ind) {
      if (CAT_HAND_MOYEN.indexOf(ind.cle) < 0) { return; }
      (niveaux || []).forEach(function (n) {
        var c = (ind.cellules || {})[n] || {};
        o.g += num(c.g);
        o.f += num(c.f);
      });
    });
    o.t = o.g + o.f;
    return o;
  }

  function sommeNiveaux(niveaux) {
    var o = { g: 0, f: 0, t: 0 };
    (niveaux || []).forEach(function (n) {
      o.g += num(n.g);
      o.f += num(n.f);
    });
    o.t = o.g + o.f;
    return o;
  }

  function classesDe(obj) {
    var n = 0;
    Object.keys(obj || {}).forEach(function (k) { n += num(obj[k]); });
    return n;
  }

  /* =======================================================================
     EXAMENS
     ======================================================================= */
  function examDepuis(o) {
    if (!o || typeof o !== "object") { return null; }
    var presents = num(o.pres_t) || (num(o.pres_g) + num(o.pres_f));
    var admis = num(o.adm_t) || (num(o.adm_t_g) + num(o.adm_t_f));
    if (!presents && !admis) { return null; }
    var e = {
      presents: presents,
      admis: admis,
      presentsG: num(o.pres_g),
      presentsF: num(o.pres_f),
      admisG: num(o.adm_t_g),
      admisF: num(o.adm_t_f)
    };
    e.pct = pctVal(e.admis, e.presents);
    return e;
  }

  function examBac(ctx) {
    var bac = (ctx.examens && ctx.examens.bac) || {};
    var out = {
      presents: 0, admis: 0, presentsG: 0, presentsF: 0,
      admisG: 0, admisF: 0, series: []
    };
    Object.keys(bac).forEach(function (cle) {
      var t = (bac[cle] && bac[cle].total) || {};
      var p = num(t.pres_t) || (num(t.pres_g) + num(t.pres_f));
      var a = num(t.adm_t) || (num(t.adm_t_g) + num(t.adm_t_f));
      if (!p && !a) { return; }
      out.presents += p;
      out.admis += a;
      out.presentsG += num(t.pres_g);
      out.presentsF += num(t.pres_f);
      out.admisG += num(t.adm_t_g);
      out.admisF += num(t.adm_t_f);
      out.series.push({
        cle: cle,
        l: BAC_LABELS[cle] || String(cle).toUpperCase(),
        presents: p,
        admis: a,
        presentsG: num(t.pres_g),
        presentsF: num(t.pres_f),
        admisG: num(t.adm_t_g),
        admisF: num(t.adm_t_f),
        pct: pctVal(a, p)
      });
    });
    out.pct = pctVal(out.admis, out.presents);
    if (!out.presents && !out.admis) { return null; }
    return out;
  }

  function examValeurs(exam, s) {
    if (!exam) { return { admis: null, presents: null, pct: null }; }
    var admis = s === "g" ? exam.admisG
              : s === "f" ? exam.admisF : exam.admis;
    var presents = s === "g" ? exam.presentsG
                 : s === "f" ? exam.presentsF : exam.presents;
    return {
      admis: num(admis),
      presents: num(presents),
      pct: pctVal(admis, presents)
    };
  }

  /* =======================================================================
     ADAPTATEURS PAR CYCLE
     ======================================================================= */
  function adaptPresco(ligne) {
    var ctx = modele("general-prescolaire").buildContext(
      donneesDe(ligne), optsLigne(ligne));
    var eff = ctx.effectifs_total || {};
    var rec = baseRecord(ligne, "prescolaire", {
      nom: nomCtx(ctx, "prescolaire", ligne),
      commune: maj(ctx.a && ctx.a.commune, "SANS COMMUNE"),
      statut: vide(ctx.a && ctx.a.statut, "—"),
      codec: vide(ctx.a && ctx.a.codec)
    });

    rec.eleves = finaliser({
      g: num(eff.eff_g), f: num(eff.eff_f), t: num(eff.eff_t)
    });
    rec.enseignants = persRecap(ctx, false);
    if (!rec.enseignants.t) {
      rec.enseignants = persListe(ctx.personnel || []);
    }
    rec.handicaps = sommeHandicaps(ctx.handicapes_total, CAT_HAND);
    rec.classes = num(eff.nb_classes) || classesDe(
      (ctx.effectifs || []).reduce(function (o, r) {
        o[r.section] = r.nb_classes; return o;
      }, {}));
    rec.sections = num(ctx.b && ctx.b.nb_sections);
    rec.niveaux = NIVEAUX.prescolaire.map(function (l, i) {
      var r = (ctx.effectifs || [])[i] || {};
      return { l: l, g: num(r.eff_g), f: num(r.eff_f) };
    });
    rec.staffCat = catsRecap(ctx, false);
    if (!rec.staffCat.some(function (x) { return (x.g + x.f) > 0; })) {
      rec.staffCat = catsListe(ctx.personnel || []);
    }
    return rec;
  }

  function adaptElementaire(ligne) {
    var ctx = global.RR.buildContext(
      donneesDe(ligne), optsLigne(ligne));
    var eff = ctx.effectifs_total || {};
    var rec = baseRecord(ligne, "elementaire", {
      nom: nomCtx(ctx, "elementaire", ligne),
      commune: maj(ctx.a && ctx.a.commune, "SANS COMMUNE"),
      statut: vide(ctx.a && ctx.a.statut, "—"),
      codec: vide(ctx.a && ctx.a.codec)
    });

    rec.eleves = finaliser({
      g: num(eff.eff_g), f: num(eff.eff_f), t: num(eff.eff_t)
    });
    rec.enseignants = persRecap(ctx, true);
    if (!rec.enseignants.t) {
      rec.enseignants = persListe(ctx.personnel || []);
    }
    rec.handicaps = finaliser({
      g: num(eff.hand_g), f: num(eff.hand_f), t: num(eff.hand_t)
    });
    if (!rec.handicaps.t) {
      rec.handicaps = sommeHandicaps(ctx.handicaps_total, CAT_HAND);
    }
    rec.classes = num(eff.nb_classes);
    if (!rec.classes) {
      rec.classes = (ctx.effectifs || []).reduce(function (n, r) {
        return n + num(r.nb_classes);
      }, 0);
    }
    rec.niveaux = NIVEAUX.elementaire.map(function (l, i) {
      var r = (ctx.effectifs || [])[i] || {};
      return { l: l, g: num(r.eff_g), f: num(r.eff_f) };
    });
    rec.staffCat = catsRecap(ctx, true);
    if (!rec.staffCat.some(function (x) { return (x.g + x.f) > 0; })) {
      rec.staffCat = catsListe(ctx.personnel || []);
    }
    return rec;
  }

  function adaptMoyen(ligne) {
    var ctx = modele("general-moyen").buildContext(
      donneesDe(ligne), { id: ligne && ligne.ecole_code });
    var nom = nomCtx(ctx, "moyen", ligne);
    var commune = maj(ctx.ident && ctx.ident.commune, "SANS COMMUNE");
    var statut = vide(ctx.ident && ctx.ident.statut, "—");
    var personnel = personnelMoyen(ctx.personnels);
    var cats = catsMoyen(ctx.personnels);

    /* --- Collège (6e à 3e) --- */
    var em = ctx.effectifsMoyen || {};
    var niveauxM = CLES_MOYEN.map(function (cle, i) {
      var o = (em.effectifs || {})[cle] || {};
      return { l: NIVEAUX.moyen[i], g: num(o.g), f: num(o.f) };
    });
    var totalM = sommeNiveaux(niveauxM);
    if (!totalM.t) {
      var e1 = (ctx.eleves1 && ctx.eleves1.les) || [];
      niveauxM.forEach(function (n, i) {
        var src = e1[i] || {};
        n.g = num(src.g); n.f = num(src.f);
      });
      totalM = sommeNiveaux(niveauxM);
    }
    var recM = baseRecord(ligne, "moyen", {
      nom: nom, commune: commune, statut: statut, codec: ""
    });
    recM.eleves = totalM;
    recM.enseignants = personnel.ens;
    recM.handicaps = handicapsMoyen(ctx, CLES_MOYEN);
    recM.classes = classesDe(em.nb);
    recM.sections = 0;
    recM.niveaux = niveauxM;
    recM.staffCat = cats;
    recM.exam = examDepuis(ctx.examens && ctx.examens.bfem &&
                           ctx.examens.bfem.total);

    /* --- Lycée (2nde à Terminale) --- */
    var es = ctx.effectifsSecondaire || {};
    var niveauxS = CLES_SECONDAIRE.map(function (cle, i) {
      var o = (es.effectifs || {})[cle] || {};
      var g = num(o.total_g), f = num(o.total_f);
      if (!g && !f && o.series) {
        Object.keys(o.series).forEach(function (s) {
          g += num(o.series[s].g);
          f += num(o.series[s].f);
        });
      }
      return { l: NIVEAUX.secondaire[i], g: g, f: f };
    });
    var totalS = sommeNiveaux(niveauxS);
    if (!totalS.t) {
      var e1s = (ctx.eleves1 && ctx.eleves1.les) || [];
      niveauxS.forEach(function (n, i) {
        var src = e1s[i + 4] || {};
        n.g = num(src.g); n.f = num(src.f);
      });
      totalS = sommeNiveaux(niveauxS);
    }
    var series = {};
    CLES_SECONDAIRE.forEach(function (cle) {
      var o = (es.effectifs || {})[cle];
      if (!o || !o.series) { return; }
      Object.keys(o.series).forEach(function (s) {
        var c = o.series[s] || {};
        if (num(c.g) + num(c.f) > 0) { series[String(s).toUpperCase()] = true; }
      });
    });
    var recS = baseRecord(ligne, "secondaire", {
      nom: nom, commune: commune, statut: statut, codec: ""
    });
    recS.eleves = totalS;
    recS.enseignants = personnel.ens;
    recS.handicaps = handicapsMoyen(ctx, CLES_SECONDAIRE);
    recS.classes = classesDe(es.nb);
    recS.niveaux = niveauxS;
    recS.staffCat = cats;
    recS.exam = examBac(ctx);
    recS.examSeries = (recS.exam && recS.exam.series) || [];
    recS.series = Object.keys(series).sort(function (a, b) {
      return a.localeCompare(b, "fr");
    });

    return [recM, recS];
  }

  /* =======================================================================
     CHARGEMENT ET COUVERTURE
     ======================================================================= */
  function ajouterErreur(texte) {
    etat.erreurs.push(String(texte));
  }

  function construireRecords() {
    var recs = [];

    etat.rapports.prescolaire.forEach(function (ligne) {
      try { recs.push(adaptPresco(ligne)); }
      catch (e) { ajouterErreur("Préscolaire " +
        ((ligne && ligne.ecole_nom) || "") + " : " + e.message); }
    });

    etat.rapports.elementaire.forEach(function (ligne) {
      try { recs.push(adaptElementaire(ligne)); }
      catch (e) { ajouterErreur("Élémentaire " +
        ((ligne && ligne.ecole_nom) || "") + " : " + e.message); }
    });

    etat.rapports.moyen.forEach(function (ligne) {
      try {
        var deux = adaptMoyen(ligne);
        var m = deux[0], s = deux[1];
        var utileM = m.eleves.t || m.classes || (m.exam && m.exam.presents);
        var utileS = s.eleves.t || s.classes || (s.exam && s.exam.presents);
        if (utileM) { recs.push(m); }
        if (utileS) { recs.push(s); }
        if (!utileM && !utileS) { recs.push(m); }
      } catch (e) {
        ajouterErreur("Moyen/secondaire " +
          ((ligne && ligne.ecole_nom) || "") + " : " + e.message);
      }
    });

    etat.records = recs;
    etat.aCodec = recs.some(function (r) { return !!r.codec; });
    etat.aSections = recs.some(function (r) { return r.sections > 0; });
    etat.aSeries = recs.some(function (r) { return r.series.length > 0; });
  }

  function couvertureSource(cycle, liste) {
    var officiels = [], vusOff = {};
    (global[liste] || []).forEach(function (n) {
      var k = normEcole(n);
      if (!k || vusOff[k]) { return; }
      vusOff[k] = true;
      officiels.push(n);
    });
    var recs = etat.records.filter(function (r) {
      /* Le rapport moyen couvre l'établissement même s'il ne contient que
         le secondaire : on compte les deux sous-cycles. */
      if (cycle === "moyen") { return r.source === "general-moyen"; }
      return r.cycle === cycle;
    });
    var parSource = {};
    recs.forEach(function (r) { parSource[r.sourceId] = r; });
    var noms = {};
    Object.keys(parSource).forEach(function (k) {
      noms[normEcole(parSource[k].nom)] = true;
    });
    var reconnus = 0;
    officiels.forEach(function (n) {
      if (noms[normEcole(n)]) { reconnus++; }
    });
    var attendus = officiels.length;
    var recus = Object.keys(parSource).length;
    return {
      cycle: cycle,
      attendus: attendus,
      recus: recus,
      reconnus: reconnus,
      horsListe: Math.max(0, recus - reconnus),
      pct: pctVal(reconnus, attendus)
    };
  }

  function construireCouverture() {
    etat.couverture.prescolaire = couvertureSource(
      "prescolaire", "RR_ECOLES_PRESCOLAIRE");
    etat.couverture.elementaire = couvertureSource(
      "elementaire", "RR_ECOLES");
    /* Moyen et secondaire partagent la même liste d'établissements : le
       rapport déposé couvre l'établissement, quel que soit le niveau. */
    var moyen = couvertureSource("moyen", "RR_ECOLES_MOYEN");
    etat.couverture.moyen = {
      cycle: "moyen",
      attendus: moyen.attendus,
      recus: moyen.recus,
      reconnus: moyen.reconnus,
      horsListe: moyen.horsListe,
      pct: moyen.pct,
      secondaire: {
        cycle: "secondaire",
        attendus: moyen.attendus,
        recus: moyen.recus,
        reconnus: moyen.reconnus,
        horsListe: moyen.horsListe,
        pct: moyen.pct
      }
    };
  }

  function couverturePourCycle(cycle) {
    if (cycle === "prescolaire") { return etat.couverture.prescolaire; }
    if (cycle === "elementaire") { return etat.couverture.elementaire; }
    if (cycle === "secondaire") {
      return etat.couverture.moyen &&
             etat.couverture.moyen.secondaire
        ? etat.couverture.moyen.secondaire
        : etat.couverture.moyen;
    }
    return etat.couverture.moyen;
  }

  function couvertureGlobale() {
    var p = etat.couverture.prescolaire || {};
    var e = etat.couverture.elementaire || {};
    var m = etat.couverture.moyen || {};
    var reconnus = num(p.reconnus) + num(e.reconnus) + num(m.reconnus);
    var attendus = num(p.attendus) + num(e.attendus) + num(m.attendus);
    return {
      reconnus: reconnus,
      attendus: attendus,
      pct: pctVal(reconnus, attendus)
    };
  }

  /* =======================================================================
     FILTRES
     ======================================================================= */
  function matchHorsEcole(r) {
    var commune = $("tb-commune") ? $("tb-commune").value : "";
    var codec = $("tb-codec") ? $("tb-codec").value : "";
    var statut = $("tb-statut") ? $("tb-statut").value : "";
    if (commune && r.commune !== commune) { return false; }
    if (codec && r.codec !== codec) { return false; }
    if (statut && r.statut !== statut) { return false; }
    return true;
  }

  function passeFiltres(r) {
    if (!matchHorsEcole(r)) { return false; }
    var ecole = $("tb-ecole") ? $("tb-ecole").value : "";
    if (ecole && normEcole(r.nom) !== ecole) { return false; }
    return true;
  }

  function recordsParCycle(cycle) {
    return etat.records.filter(function (r) {
      return cycle === "global" || r.cycle === cycle;
    });
  }

  function selectionPour(cycle) {
    return recordsParCycle(cycle).filter(passeFiltres);
  }

  function afficherChamp(el, oui) {
    if (!el || !el.closest) { return; }
    var c = el.closest(".champ");
    if (c) { c.style.display = oui ? "" : "none"; }
  }

  function remplirSelect(el, items, libelleTout) {
    if (!el) { return; }
    var courant = el.value;
    var vals = (items || []).map(function (x) {
      return typeof x === "string" ? { v: x, t: x } : x;
    });
    var html = '<option value="">' + esc(libelleTout) + "</option>";
    vals.forEach(function (x) {
      html += '<option value="' + esc(x.v) + '">' + esc(x.t) + "</option>";
    });
    el.innerHTML = html;
    if (courant && vals.some(function (x) { return x.v === courant; })) {
      el.value = courant;
    } else {
      el.value = "";
    }
  }

  function rafraichirEcoles() {
    var recs = recordsParCycle(etat.actif).filter(matchHorsEcole);
    var vus = {}, options = [];
    recs.forEach(function (r) {
      var k = normEcole(r.nom);
      if (!k || vus[k]) { return; }
      vus[k] = true;
      options.push({ v: k, t: r.nom });
    });
    options.sort(function (a, b) { return a.t.localeCompare(b.t, "fr"); });
    remplirSelect($("tb-ecole"), options,
      options.length ? "Tous les établissements" : "Aucun établissement");
  }

  function rafraichirOptions() {
    var recs = etat.records;
    var communes = uniques(recs.map(function (r) { return r.commune; }));
    var codecs = uniques(recs.map(function (r) { return r.codec; }));
    var statuts = uniques(recs.map(function (r) { return r.statut; }));

    remplirSelect($("tb-commune"), communes, "Toutes les communes");
    remplirSelect($("tb-codec"), codecs, "Tous les CODEC");
    remplirSelect($("tb-statut"), statuts, "Tous les statuts");

    afficherChamp($("tb-codec"), etat.aCodec && codecs.length > 0);
    afficherChamp($("tb-statut"), statuts.length > 0);
    rafraichirEcoles();
  }

  function reinitialiserFiltres() {
    ["tb-commune", "tb-codec", "tb-ecole", "tb-statut"].forEach(function (id) {
      if ($(id)) { $(id).value = ""; }
    });
    if ($("tb-sexe")) { $("tb-sexe").value = "tous"; }
    rafraichirOptions();
    rendre();
  }

  function descriptionFiltres() {
    var p = [];
    var commune = $("tb-commune") ? $("tb-commune").value : "";
    var codec = $("tb-codec") ? $("tb-codec").value : "";
    var ecole = $("tb-ecole") ? $("tb-ecole").value : "";
    var statut = $("tb-statut") ? $("tb-statut").value : "";
    p.push(commune ? "Commune : " + commune : "Toutes les communes");
    if (etat.aCodec) {
      p.push(codec ? "CODEC : " + codec : "Tous les CODEC");
    }
    if (ecole && $("tb-ecole").selectedIndex >= 0) {
      p.push("Établissement : " +
        $("tb-ecole").options[$("tb-ecole").selectedIndex].textContent);
    }
    if (statut) { p.push("Statut : " + statut); }
    p.push("Sexe : " + (sexe() === "g" ? "garçons"
      : sexe() === "f" ? "filles" : "garçons et filles"));
    return p.join("  ·  ");
  }

  function initialiserFiltres() {
    rafraichirOptions();

    ["tb-commune", "tb-codec", "tb-statut"].forEach(function (id) {
      var el = $(id);
      if (el) {
        el.addEventListener("change", function () {
          rafraichirEcoles();
          rendre();
        });
      }
    });
    if ($("tb-ecole")) {
      $("tb-ecole").addEventListener("change", rendre);
    }
    if ($("tb-sexe")) {
      $("tb-sexe").addEventListener("change", rendre);
    }
    if ($("tb-reset")) {
      $("tb-reset").addEventListener("click", reinitialiserFiltres);
    }
    if ($("tb-xlsx")) {
      $("tb-xlsx").addEventListener("click", exporterXlsx);
    }
  }

  /* =======================================================================
     AGRÉGATION
     ======================================================================= */
  function agreger(sel) {
    var a = {
      n: 0,
      rapports: 0,
      eleves: { g: 0, f: 0, t: 0 },
      enseignants: { g: 0, f: 0, t: 0 },
      handicaps: { g: 0, f: 0, t: 0 },
      classes: 0,
      sections: 0,
      series: 0,
      examAdmis: 0,
      examPresents: 0
    };
    var etabs = {}, sources = {}, staffVus = {};

    sel.forEach(function (r) {
      var ke = cleEtab(r);
      if (!etabs[ke]) { etabs[ke] = true; }
      if (!sources[r.sourceId]) { sources[r.sourceId] = true; }

      add(a.eleves, r.eleves);
      add(a.handicaps, r.handicaps);
      a.classes += num(r.classes);
      a.sections += num(r.sections);
      a.series += (r.series || []).length;

      /* Personnel partagé moyen/secondaire : compté une seule fois. */
      if (!staffVus[r.staffId]) {
        staffVus[r.staffId] = true;
        add(a.enseignants, r.enseignants);
      }

      if (r.exam) {
        var ev = examValeurs(r.exam, sexe());
        a.examAdmis += ev.admis;
        a.examPresents += ev.presents;
      }
    });

    finaliser(a.eleves);
    finaliser(a.enseignants);
    finaliser(a.handicaps);
    a.n = Object.keys(etabs).length;
    a.rapports = Object.keys(sources).length;
    a.examPct = pctVal(a.examAdmis, a.examPresents);
    return a;
  }

  function niveauxAgreges(sel) {
    var map = {};
    sel.forEach(function (r) {
      (r.niveaux || []).forEach(function (n) {
        if (!map[n.l]) { map[n.l] = { l: n.l, g: 0, f: 0 }; }
        map[n.l].g += num(n.g);
        map[n.l].f += num(n.f);
      });
    });
    return Object.keys(map).map(function (k) { return map[k]; });
  }

  function staffAgrege(sel) {
    var map = {};
    sel.forEach(function (r) {
      (r.staffCat || []).forEach(function (c) {
        if (!map[c.l]) { map[c.l] = { l: c.l, g: 0, f: 0 }; }
        map[c.l].g += num(c.g);
        map[c.l].f += num(c.f);
      });
    });
    return Object.keys(map).map(function (k) { return map[k]; });
  }

  /* =======================================================================
     GRAPHIQUES SVG
     ======================================================================= */
  function legende(items) {
    return '<div class="legende">' + items.map(function (i) {
      return '<span class="leg"><i style="background:' + i.couleur +
             '"></i>' + esc(i.nom) + "</span>";
    }).join("") + "</div>";
  }

  function svgVide(texte) {
    return '<div class="vide">' + esc(texte || "Aucune donnée à afficher.") +
           "</div>";
  }

  function tronquer(s, n) {
    s = String(s === null || s === undefined ? "" : s);
    return s.length > n ? s.slice(0, n - 1) + "…" : s;
  }

  function svgBarres(cats, series, opts) {
    opts = opts || {};
    if (!cats.length || !series.length) {
      return svgVide(opts.vide || "Aucune donnée à afficher.");
    }
    var max = 0;
    series.forEach(function (s) {
      (s.valeurs || []).forEach(function (v) { max = Math.max(max, num(v)); });
    });
    if (!max) { return svgVide(opts.vide || "Aucune donnée à afficher."); }

    var W = 720, H = 300;
    var m = { l: 48, r: 18, t: 18, b: 58 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var groupW = iw / Math.max(1, cats.length);
    var bw = Math.min(38, groupW * 0.64 / Math.max(1, series.length));
    var out = [];
    var ticks = 4;

    for (var t = 0; t <= ticks; t++) {
      var y = m.t + ih - ih * t / ticks;
      var v = max * t / ticks;
      out.push('<line x1="' + m.l + '" y1="' + y.toFixed(1) +
               '" x2="' + (W - m.r) + '" y2="' + y.toFixed(1) +
               '" stroke="#e3e9f1" stroke-width="1"/>');
      out.push('<text class="ax" x="' + (m.l - 7) + '" y="' +
               (y + 3).toFixed(1) + '" text-anchor="end">' +
               esc(fmt(v)) + "</text>");
    }

    cats.forEach(function (cat, i) {
      var x0 = m.l + i * groupW + (groupW - bw * series.length) / 2;
      series.forEach(function (ser, j) {
        var v = num((ser.valeurs || [])[i]);
        var h = max > 0 ? v / max * ih : 0;
        var x = x0 + j * bw;
        var y = m.t + ih - h;
        out.push('<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) +
                 '" width="' + Math.max(1, bw - 3).toFixed(1) +
                 '" height="' + Math.max(0, h).toFixed(1) +
                 '" rx="2" fill="' + ser.couleur + '"><title>' +
                 esc(ser.nom + " — " + cat + " : " + fmt(v)) +
                 "</title></rect>");
        if (v > 0 && h > 22) {
          out.push('<text class="val" x="' + (x + bw / 2).toFixed(1) +
                   '" y="' + (y - 4).toFixed(1) + '" text-anchor="middle">' +
                   fmt(v) + "</text>");
        }
      });
      out.push('<text class="lbl" x="' + (m.l + (i + 0.5) * groupW).toFixed(1) +
               '" y="' + (H - 32) + '" text-anchor="middle">' +
               esc(tronquer(cat, 14)) + "</text>");
    });

    out.push('<line x1="' + m.l + '" y1="' + (m.t + ih) + '" x2="' +
             (W - m.r) + '" y2="' + (m.t + ih) +
             '" stroke="#9fb0c4" stroke-width="1"/>');

    return '<svg viewBox="0 0 ' + W + " " + H + '" role="img">' +
           out.join("") + "</svg>" +
           (series.length > 1 ? legende(series.map(function (s) {
             return { nom: s.nom, couleur: s.couleur };
           })) : "");
  }

  function svgPourcent(rows, opts) {
    opts = opts || {};
    if (!rows.length) {
      return svgVide(opts.vide || "Aucune donnée à afficher.");
    }
    var W = 720, m = { l: 190, r: 74, t: 16, b: 20 };
    var rh = 30, H = Math.max(150, m.t + rows.length * rh + m.b);
    var iw = W - m.l - m.r;
    var out = [];

    rows.forEach(function (r, i) {
      var y = m.t + i * rh;
      var p = r.p === null || r.p === undefined ? 0 : Math.max(0, Math.min(100, dec(r.p)));
      var w = iw * p / 100;
      out.push('<text class="lbl" x="' + (m.l - 10) + '" y="' +
               (y + rh / 2 + 4) + '" text-anchor="end">' +
               esc(tronquer(r.label, 29)) + "</text>");
      out.push('<rect x="' + m.l + '" y="' + (y + 6) + '" width="' + iw +
               '" height="15" rx="3" fill="' + C.piste + '"/>');
      if (p > 0) {
        out.push('<rect x="' + m.l + '" y="' + (y + 6) + '" width="' +
                 Math.max(2, w).toFixed(1) + '" height="15" rx="3" fill="' +
                 (r.couleur || C.bleu) + '"><title>' + esc(r.label + " : " +
                 (r.note ? r.note + " — " : "") + fmt1(p) + " %") +
                 "</title></rect>");
      }
      out.push('<text class="pct" x="' + (W - 8) + '" y="' +
               (y + rh / 2 + 4) + '" text-anchor="end">' +
               (r.p === null || r.p === undefined ? "—" : fmt1(p) + " %") +
               "</text>");
      if (r.note) {
        out.push('<text class="' + (p > 35 ? "note" : "ax") +
                 '" x="' + (m.l + 6) + '" y="' +
                 (y + rh / 2 + 4) + '">' + esc(r.note) + "</text>");
      }
    });

    return '<svg viewBox="0 0 ' + W + " " + H + '" role="img">' +
           out.join("") + "</svg>";
  }

  function rendreCharts(sel) {
    var cycle = etat.actif;
    var s = sexe();
    var titre1 = cycle === "global"
      ? "Élèves par cycle"
      : cycle === "prescolaire" ? "Effectifs par section"
      : cycle === "elementaire" ? "Effectifs par cours"
      : cycle === "moyen" ? "Effectifs par niveau (collège)"
      : "Effectifs par niveau (lycée)";
    if ($("tb-chart1-titre")) { $("tb-chart1-titre").textContent = titre1; }

    var cats = [], series = [];
    if (cycle === "global") {
      cats = ["Préscolaire", "Élémentaire", "Moyen", "Secondaire"];
      var parCycle = {};
      ONGLETS.slice(1).forEach(function (o) {
        parCycle[o.id] = { g: 0, f: 0 };
      });
      sel.forEach(function (r) {
        if (!parCycle[r.cycle]) { return; }
        parCycle[r.cycle].g += num(r.eleves.g);
        parCycle[r.cycle].f += num(r.eleves.f);
      });
      series = [
        { nom: "Garçons", couleur: C.garcons,
          valeurs: ONGLETS.slice(1).map(function (o) { return parCycle[o.id].g; }) },
        { nom: "Filles", couleur: C.filles,
          valeurs: ONGLETS.slice(1).map(function (o) { return parCycle[o.id].f; }) }
      ];
    } else {
      var niv = niveauxAgreges(sel);
      var ordre = NIVEAUX[cycle] || [];
      niv.sort(function (a, b) {
        return ordre.indexOf(a.l) - ordre.indexOf(b.l);
      });
      cats = niv.map(function (n) { return n.l; });
      series = [
        { nom: "Garçons", couleur: C.garcons,
          valeurs: niv.map(function (n) { return n.g; }) },
        { nom: "Filles", couleur: C.filles,
          valeurs: niv.map(function (n) { return n.f; }) }
      ];
    }

    if (s === "g") { series = series.filter(function (x) { return x.nom === "Garçons"; }); }
    if (s === "f") { series = series.filter(function (x) { return x.nom === "Filles"; }); }

    $("tb-chart1").innerHTML = svgBarres(cats, series, {
      vide: "Aucun effectif pour ces filtres."
    });

    /* --- Deuxième graphique : couverture, personnel ou examens --- */
    var titre2 = "Répartition";
    var html2 = "";
    if (cycle === "global") {
      titre2 = "Couverture des rapports";
      var rows = [
        { label: "Préscolaire", p: etat.couverture.prescolaire &&
          etat.couverture.prescolaire.pct,
          note: etat.couverture.prescolaire ?
            etat.couverture.prescolaire.reconnus + "/" +
            etat.couverture.prescolaire.attendus : "",
          couleur: "#7a5aa6" },
        { label: "Élémentaire", p: etat.couverture.elementaire &&
          etat.couverture.elementaire.pct,
          note: etat.couverture.elementaire ?
            etat.couverture.elementaire.reconnus + "/" +
            etat.couverture.elementaire.attendus : "",
          couleur: C.bleu },
        { label: "Moyen / Secondaire", p: etat.couverture.moyen &&
          etat.couverture.moyen.pct,
          note: etat.couverture.moyen ?
            etat.couverture.moyen.reconnus + "/" +
            etat.couverture.moyen.attendus : "",
          couleur: C.vert }
      ];
      html2 = svgPourcent(rows, {
        vide: "Listes officielles indisponibles."
      }) + '<div class="petit mt">Part des établissements de la liste ' +
        'officielle ayant déposé un rapport. La couverture est calculée ' +
        'sur l’ensemble des rapports, indépendamment des filtres.</div>';
    } else if (cycle === "moyen") {
      titre2 = "Réussite au BFEM";
      var rowsM = sel.filter(function (r) { return r.exam; })
        .sort(function (a, b) {
          return (b.exam.pct || 0) - (a.exam.pct || 0);
        })
        .slice(0, 18)
        .map(function (r) {
          var e = examValeurs(r.exam, s);
          return {
            label: r.nom,
            p: e.pct,
            note: e.presents ? e.admis + "/" + e.presents : "",
            couleur: C.vert
          };
        });
      html2 = svgPourcent(rowsM, {
        vide: "Aucun résultat BFEM renseigné pour ces filtres."
      }) + '<div class="petit mt">Taux d’admission (normale + ' +
        'remplacement), établissements avec données.</div>';
    } else if (cycle === "secondaire") {
      titre2 = "Réussite au BAC par série";
      var mapS = {}, ordreS = ["L1", "L2", "L'1", "S1", "S2"];
      sel.forEach(function (r) {
        (r.examSeries || []).forEach(function (x) {
          if (!mapS[x.l]) { mapS[x.l] = { l: x.l, a: 0, p: 0 }; }
          var a = s === "g" ? x.admisG
                : s === "f" ? x.admisF : x.admis;
          var p = s === "g" ? x.presentsG
                : s === "f" ? x.presentsF : x.presents;
          mapS[x.l].a += num(a);
          mapS[x.l].p += num(p);
        });
      });
      var rowsS = Object.keys(mapS).map(function (k) { return mapS[k]; });
      rowsS.sort(function (a, b) {
        return ordreS.indexOf(a.l) - ordreS.indexOf(b.l);
      });
      rowsS = rowsS.map(function (x) {
        return {
          label: x.l,
          p: pctVal(x.a, x.p),
          note: x.p ? x.a + "/" + x.p : "",
          couleur: C.filles2
        };
      });
      html2 = svgPourcent(rowsS, {
        vide: "Aucun résultat BAC renseigné pour ces filtres."
      }) + '<div class="petit mt">Taux d’admission BAC par série ' +
        '(normale + remplacement).</div>';
    } else {
      titre2 = "Personnel par catégorie";
      var st = staffAgrege(sel);
      var cats2 = st.map(function (x) { return x.l; });
      var series2 = [
        { nom: "Hommes", couleur: C.garcons,
          valeurs: st.map(function (x) { return x.g; }) },
        { nom: "Femmes", couleur: C.filles,
          valeurs: st.map(function (x) { return x.f; }) }
      ];
      if (s === "g") { series2 = series2.filter(function (x) { return x.nom === "Hommes"; }); }
      if (s === "f") { series2 = series2.filter(function (x) { return x.nom === "Femmes"; }); }
      html2 = svgBarres(cats2, series2, {
        vide: "Aucun personnel renseigné pour ces filtres."
      });
    }

    if ($("tb-chart2-titre")) { $("tb-chart2-titre").textContent = titre2; }
    $("tb-chart2").innerHTML = html2;
  }

  /* =======================================================================
     TABLEAU DE SYNTHÈSE
     ======================================================================= */
  function libelleEleves() {
    var s = sexe();
    return s === "g" ? "Élèves garçons" : s === "f" ? "Élèves filles" : "Élèves";
  }

  function colonnesPour(cycle) {
    var cols = [
      { cle: "nom", titre: "Établissement", texte: true, w: 38 },
      { cle: "commune", titre: "Commune", texte: true, w: 20 }
    ];
    if (cycle === "global") {
      cols.push({ cle: "cycles", titre: "Cycles", html: true, w: 24 });
    }
    if (cycle === "elementaire" && etat.aCodec) {
      cols.push({ cle: "codec", titre: "CODEC", texte: true, w: 13 });
    }
    if (cycle === "prescolaire") {
      if (etat.aSections) {
        cols.push({ cle: "sections", titre: "Sections", num: true, w: 10 });
      }
      cols.push({ cle: "classes", titre: "Classes", num: true, w: 10 });
    } else if (cycle === "secondaire") {
      if (etat.aSeries) {
        cols.push({ cle: "nbSeries", titre: "Séries", num: true, w: 10 });
      }
      cols.push({ cle: "classes", titre: "Classes", num: true, w: 10 });
    } else if (cycle !== "global") {
      cols.push({ cle: "classes", titre: "Classes", num: true, w: 10 });
    }
    cols.push({ cle: "eleves", titre: libelleEleves(), sexe: true, num: true, w: 12 });
    cols.push({ cle: "pctF", titre: "Part filles (%)", pct: true, num: true, w: 12 });
    cols.push({ cle: "ens", titre: "Enseignants", sexe: true, num: true, w: 12 });
    cols.push({ cle: "hand", titre: "Handicapés", sexe: true, num: true, w: 12 });
    if (cycle === "moyen") {
      cols.push({ cle: "examAdmis", titre: "Admis BFEM", num: true, w: 12 });
      cols.push({ cle: "examPct", titre: "Taux BFEM (%)", pct: true, num: true, w: 12 });
    }
    if (cycle === "secondaire") {
      cols.push({ cle: "examAdmis", titre: "Admis BAC", num: true, w: 12 });
      cols.push({ cle: "examPct", titre: "Taux BAC (%)", pct: true, num: true, w: 12 });
    }
    cols.push({ cle: "statut", titre: "Statut", texte: true, w: 14 });
    return cols;
  }

  function trierLignes(rows) {
    rows.sort(function (a, b) {
      return String(a.commune || "").localeCompare(b.commune || "", "fr") ||
             String(a.nom || "").localeCompare(b.nom || "", "fr");
    });
    return rows;
  }

  function ligneDepuisRecord(r, s) {
    var ev = examValeurs(r.exam, s);
    return {
      nom: r.nom,
      commune: r.commune,
      statut: r.statut,
      codec: r.codec || "—",
      sections: num(r.sections),
      classes: num(r.classes),
      nbSeries: (r.series || []).length,
      eleves: { g: num(r.eleves.g), f: num(r.eleves.f), t: num(r.eleves.t) },
      ens: { g: num(r.enseignants.g), f: num(r.enseignants.f), t: num(r.enseignants.t) },
      hand: { g: num(r.handicaps.g), f: num(r.handicaps.f), t: num(r.handicaps.t) },
      pctF: pctVal(r.eleves.f, r.eleves.t),
      examAdmis: ev.admis,
      examPresents: ev.presents,
      examPct: ev.pct
    };
  }

  function construireTableau(sel, cycle) {
    var s = sexe();
    var cols = colonnesPour(cycle);
    var rows = [];

    if (cycle === "global") {
      var map = {}, ordre = {};
      ONGLETS.slice(1).forEach(function (o, i) { ordre[o.id] = i; });
      sel.forEach(function (r) {
        var k = r.sourceId;
        if (!map[k]) {
          map[k] = {
            nom: r.nom,
            commune: r.commune,
            statut: r.statut,
            cycles: {},
            eleves: { g: 0, f: 0, t: 0 },
            ens: { g: 0, f: 0, t: 0 },
            hand: { g: 0, f: 0, t: 0 },
            staffAjoute: false
          };
        }
        var o = map[k];
        add(o.eleves, r.eleves);
        add(o.hand, r.handicaps);
        if (!o.staffAjoute) {
          add(o.ens, r.enseignants);
          o.staffAjoute = true;
        }
        o.cycles[r.cycle] = true;
      });
      rows = Object.keys(map).map(function (k) {
        var o = map[k];
        var cy = Object.keys(o.cycles).sort(function (a, b) {
          return ordre[a] - ordre[b];
        });
        finaliser(o.eleves);
        finaliser(o.ens);
        finaliser(o.hand);
        return {
          nom: o.nom,
          commune: o.commune,
          statut: o.statut,
          cycles: cy.map(function (c) {
            return '<span class="tb-cycle">' + esc(LIB_CYCLE[c]) + "</span>";
          }).join(" "),
          cyclesTexte: cy.map(function (c) { return LIB_CYCLE[c]; }).join(" + "),
          eleves: o.eleves,
          ens: o.ens,
          hand: o.hand,
          pctF: pctVal(o.eleves.f, o.eleves.t)
        };
      });
    } else {
      rows = sel.map(function (r) { return ligneDepuisRecord(r, s); });
    }

    trierLignes(rows);

    var t = {
      nom: "TOTAL GÉNÉRAL",
      eleves: { g: 0, f: 0, t: 0 },
      ens: { g: 0, f: 0, t: 0 },
      hand: { g: 0, f: 0, t: 0 },
      classes: 0,
      sections: 0,
      nbSeries: 0,
      examAdmis: 0,
      examPresents: 0
    };
    rows.forEach(function (r) {
      add(t.eleves, r.eleves);
      add(t.ens, r.ens);
      add(t.hand, r.hand);
      t.classes += num(r.classes);
      t.sections += num(r.sections);
      t.nbSeries += num(r.nbSeries);
      t.examAdmis += num(r.examAdmis);
      t.examPresents += num(r.examPresents);
    });
    finaliser(t.eleves);
    finaliser(t.ens);
    finaliser(t.hand);
    t.pctF = pctVal(t.eleves.f, t.eleves.t);
    t.examPct = pctVal(t.examAdmis, t.examPresents);

    return { cycle: cycle, cols: cols, rows: rows, totaux: t };
  }

  function valeurCellule(row, col, s) {
    if (col.html) { return row[col.cle] || ""; }
    if (col.sexe) { return fmt(valeurSexe(row[col.cle], s)); }
    var v = row[col.cle];
    if (v === null || v === undefined || v === "") { return "—"; }
    if (col.pct) { return fmt1(v) + " %"; }
    if (col.num) { return fmt(v); }
    return String(v);
  }

  function rendreTableau(sel) {
    var tab = construireTableau(sel, etat.actif);
    var cols = tab.cols;
    var s = sexe();
    var thead = $("tb-table").querySelector("thead");
    var tbody = $("tb-table").querySelector("tbody");

    thead.innerHTML = "<tr>" + cols.map(function (c) {
      var cls = c.num || c.pct ? "num" : (c.html ? "centre" : "");
      return "<th" + (cls ? ' class="' + cls + '"' : "") + ">" +
             esc(c.titre) + "</th>";
    }).join("") + "</tr>";

    if (!tab.rows.length) {
      tbody.innerHTML = '<tr><td colspan="' + cols.length +
        '" style="text-align:center;color:#777;">Aucun établissement pour ' +
        "ces filtres.</td></tr>";
      $("tb-table-nb").textContent = "";
      return;
    }

    var html = tab.rows.map(function (r) {
      return "<tr>" + cols.map(function (c) {
        var cls = c.num || c.pct ? "num" : (c.html ? "centre" : "");
        var v = valeurCellule(r, c, s);
        if (c.html) {
          return '<td class="' + cls + '">' + v + "</td>";
        }
        if (c.cle === "nom") {
          return '<td class="' + cls + '"><b>' + esc(v) + "</b></td>";
        }
        return "<td" + (cls ? ' class="' + cls + '"' : "") + ">" +
               esc(v) + "</td>";
      }).join("") + "</tr>";
    });

    var tot = tab.totaux;
    html.push('<tr class="total-general">' + cols.map(function (c, i) {
      if (i === 0) {
        return "<td>" + esc(tot.nom) + "</td>";
      }
      if (!c.num && !c.pct) { return "<td></td>"; }
      if (c.cle === "pctF") {
        return '<td class="num">' + (tot.pctF === null ? "—" :
          fmt1(tot.pctF) + " %") + "</td>";
      }
      if (c.cle === "examPct") {
        return '<td class="num">' + (tot.examPct === null ? "—" :
          fmt1(tot.examPct) + " %") + "</td>";
      }
      if (c.sexe) {
        return '<td class="num">' + fmt(valeurSexe(tot[c.cle], s)) + "</td>";
      }
      return '<td class="num">' + fmt(tot[c.cle]) + "</td>";
    }).join("") + "</tr>");

    tbody.innerHTML = html.join("");
    $("tb-table-nb").textContent = "— " + fmt(tab.rows.length) + " ligne(s)";
  }

  /* =======================================================================
     KPI
     ======================================================================= */
  function carte(valeur, libelle, sous) {
    return '<div class="stat"><div class="valeur">' + valeur +
      '</div><div class="libelle">' + esc(libelle) + "</div>" +
      (sous ? '<div class="sous">' + sous + "</div>" : "") + "</div>";
  }

  function sousEleves(a) {
    var s = sexe();
    if (s === "tous") {
      return "<b>" + fmt(a.eleves.g) + "</b> garçons · <b>" +
        fmt(a.eleves.f) + "</b> filles · <b>" +
        pctTxt(a.eleves.f, a.eleves.t) + "</b> de filles";
    }
    return "<b>" + pctTxt(valeurSexe(a.eleves, s), a.eleves.t) +
      "</b> des " + fmt(a.eleves.t) + " élèves";
  }

  function sousPersonnel(a) {
    return "H <b>" + fmt(a.enseignants.g) + "</b> · F <b>" +
      fmt(a.enseignants.f) + "</b>";
  }

  function rendreStats(sel) {
    var a = agreger(sel);
    var s = sexe();
    var html = [];
    var cycle = etat.actif;

    if (cycle === "global") {
      var cg = couvertureGlobale();
      var p = etat.couverture.prescolaire || {};
      var e = etat.couverture.elementaire || {};
      var m = etat.couverture.moyen || {};
      html.push(carte(fmt(a.n), "Établissements",
        "<b>" + fmt(a.rapports) + "</b> rapport(s) · " +
        fmt(a.n) + " établissement(s) distinct(s)"));
      html.push(carte(fmt(valeurSexe(a.eleves, s)),
        s === "g" ? "Élèves garçons" : s === "f" ? "Élèves filles" : "Élèves",
        sousEleves(a)));
      html.push(carte(pctTxt(a.eleves.f, a.eleves.t), "Part de filles",
        "<b>" + fmt(a.eleves.f) + "</b> filles sur <b>" +
        fmt(a.eleves.t) + "</b> élèves"));
      html.push(carte(fmt(valeurSexe(a.enseignants, s)), "Enseignants",
        sousPersonnel(a)));
      html.push(carte(fmt(valeurSexe(a.handicaps, s)), "Handicapés",
        "<b>" + pctTxt(valeurSexe(a.handicaps, s),
          valeurSexe(a.eleves, s)) + "</b> des élèves"));
      html.push(carte(cg.pct === null ? "—" : fmt1(cg.pct) + " %",
        "Couverture",
        "Présc. <b>" + fmt(p.reconnus) + "/" + fmt(p.attendus) +
        "</b> · Élém. <b>" + fmt(e.reconnus) + "/" + fmt(e.attendus) +
        "</b> · Moy. <b>" + fmt(m.reconnus) + "/" + fmt(m.attendus) + "</b>"));
    } else {
      var cv = couverturePourCycle(cycle) || {};
      html.push(carte(fmt(a.n), "Établissements",
        "<b>" + fmt(cv.reconnus) + "</b> / " + fmt(cv.attendus) +
        " de la liste officielle · " + pctTxt(cv.reconnus, cv.attendus)));
      html.push(carte(fmt(valeurSexe(a.eleves, s)), libelleEleves(),
        sousEleves(a)));
      html.push(carte(pctTxt(a.eleves.f, a.eleves.t), "Part de filles",
        "<b>" + fmt(a.eleves.f) + "</b> filles sur <b>" +
        fmt(a.eleves.t) + "</b> élèves"));

      if (cycle === "prescolaire" && a.sections) {
        html.push(carte(fmt(a.sections), "Sections",
          "<b>" + fmt(a.classes) + "</b> classe(s) pédagogique(s)"));
      } else if (cycle === "prescolaire" || cycle === "elementaire") {
        html.push(carte(fmt(a.classes), "Classes",
          "classes pédagogiques déclarées"));
      }

      html.push(carte(fmt(valeurSexe(a.enseignants, s)), "Enseignants",
        sousPersonnel(a)));
      html.push(carte(fmt(valeurSexe(a.handicaps, s)), "Handicapés",
        "<b>" + pctTxt(valeurSexe(a.handicaps, s),
          valeurSexe(a.eleves, s)) + "</b> des élèves"));

      if (cycle === "moyen" || cycle === "secondaire") {
        var nomEx = cycle === "moyen" ? "BFEM" : "BAC";
        var sousEx = "<b>" + fmt(a.classes) + "</b> classe(s)";
        if (cycle === "secondaire" && a.series) {
          sousEx += " · <b>" + fmt(a.series) + "</b> série(s)";
        }
        sousEx += " · " + pctTxt(a.examAdmis, a.examPresents) +
          " des présents · <b>" + fmt(a.examPresents) + "</b> présent(s)";
        html.push(carte(a.examPresents ? fmt(a.examAdmis) : "—",
          "Admis " + nomEx, sousEx));
      }
    }

    $("tb-stats").innerHTML = html.join("");
  }

  /* =======================================================================
     ONGLETS ET RENDU
     ======================================================================= */
  function rendreOnglets() {
    var html = ONGLETS.map(function (o) {
      var recs = recordsParCycle(o.id);
      var n = compterSources(recs);
      return '<button type="button" class="btn petit' +
        (etat.actif === o.id ? " actif" : "") +
        '" data-tab="' + o.id + '" role="tab" aria-selected="' +
        (etat.actif === o.id ? "true" : "false") + '">' + esc(o.nom) +
        '<span class="tb-compte">' + fmt(n) + "</span></button>";
    }).join("");
    $("tb-onglets").innerHTML = html;
    Array.prototype.forEach.call(
      $("tb-onglets").querySelectorAll("button[data-tab]"),
      function (b) {
        b.addEventListener("click", function () {
          etat.actif = b.getAttribute("data-tab");
          rafraichirEcoles();
          rendre();
        });
      });
  }

  function rendreEtatFiltres(sel) {
    var el = $("tb-filtre-etat");
    if (el) {
      el.innerHTML = "<b>" + fmt(compterSources(sel)) + "</b> rapport(s) · <b>" +
        fmt(compterEtabs(sel)) + "</b> établissement(s) affiché(s)";
    }
    var note = $("tb-table-note");
    if (note) {
      if (etat.actif === "global") {
        note.innerHTML = "Les rapports moyen et secondaire d’un même " +
          "établissement sont regroupés sur une ligne ; le personnel est " +
          "compté une seule fois. Le préscolaire succinct est exclu : seul " +
          "le rapport général préscolaire est intégré.";
      } else if (etat.actif === "moyen" || etat.actif === "secondaire") {
        note.innerHTML = "Le personnel est commun à l’établissement : il " +
          "apparaît dans les deux sous-onglets (moyen et secondaire) mais " +
          "n’est compté qu’une fois dans la vue globale. La liste officielle " +
          "des 17 établissements est commune aux deux sous-onglets.";
      } else if (etat.actif === "prescolaire") {
        note.innerHTML = "Le préscolaire utilise uniquement le rapport " +
          "général préscolaire. Les rapports succincts ne sont pas " +
          "additionnés.";
      } else {
        note.innerHTML = "Les effectifs, le personnel et les handicapés " +
          "sont additionnés à partir des rapports déposés.";
      }
    }
  }

  function rendre() {
    if (!etat.pret) { return; }
    var sel = selectionPour(etat.actif);
    rendreOnglets();
    rendreStats(sel);
    rendreCharts(sel);
    rendreTableau(sel);
    rendreEtatFiltres(sel);
  }

  /* =======================================================================
     EXPORT XLSX GLOBAL
     ======================================================================= */
  function valeurExport(row, col, s) {
    if (col.cle === "cycles") { return row.cyclesTexte || ""; }
    if (col.sexe) { return valeurSexe(row[col.cle], s); }
    var v = row[col.cle];
    if (v === null || v === undefined || v === "") { return ""; }
    if (col.pct) { return Math.round(dec(v) * 10) / 10; }
    if (col.num) { return num(v); }
    return String(v);
  }

  function ligneTotalExport(tab, s) {
    var t = tab.totaux;
    return tab.cols.map(function (c, i) {
      if (i === 0) { return "TOTAL GÉNÉRAL"; }
      if (!c.num && !c.pct) { return ""; }
      if (c.cle === "pctF") { return t.pctF === null ? "" : t.pctF; }
      if (c.cle === "examPct") { return t.examPct === null ? "" : t.examPct; }
      if (c.sexe) { return valeurSexe(t[c.cle], s); }
      return num(t[c.cle]);
    });
  }

  function indicateursFeuille(cycle, sel) {
    var a = agreger(sel);
    var s = sexe();
    var cv = couverturePourCycle(cycle) || {};
    var rows = [];
    rows.push(["Indicateur", "Valeur", "Détail"]);
    var detailListe = cycle === "global"
      ? "Couverture globale : " + (couvertureGlobale().pct === null ? "—" :
        fmt1(couvertureGlobale().pct) + " %")
      : "Liste : " + fmt(cv.reconnus) + "/" + fmt(cv.attendus);
    rows.push(["Établissements", a.n,
      "Rapports : " + a.rapports + " · " + detailListe]);
    rows.push(["Élèves", valeurSexe(a.eleves, s),
      "G : " + a.eleves.g + " · F : " + a.eleves.f +
      " · Part filles : " + pctTxt(a.eleves.f, a.eleves.t)]);
    rows.push(["Enseignants", valeurSexe(a.enseignants, s),
      "H : " + a.enseignants.g + " · F : " + a.enseignants.f]);
    rows.push(["Handicapés", valeurSexe(a.handicaps, s),
      pctTxt(valeurSexe(a.handicaps, s), valeurSexe(a.eleves, s)) +
      " des élèves"]);
    if (cycle === "prescolaire") {
      rows.push(["Sections", a.sections, "Classes : " + a.classes]);
    } else if (cycle === "secondaire") {
      rows.push(["Classes", a.classes, "Séries : " + a.series]);
    } else if (cycle !== "global") {
      rows.push(["Classes", a.classes, ""]);
    }
    if (cycle === "moyen" || cycle === "secondaire") {
      rows.push(["Admis " + (cycle === "moyen" ? "BFEM" : "BAC"),
        a.examAdmis,
        pctTxt(a.examAdmis, a.examPresents) + " des présents (" +
        a.examPresents + " présent(s))"]);
    }
    if (cycle === "global") {
      var cg = couvertureGlobale();
      rows.push(["Couverture globale",
        cg.pct === null ? "—" : fmt1(cg.pct) + " %",
        "Présc. " + fmt(etat.couverture.prescolaire.reconnus) + "/" +
        fmt(etat.couverture.prescolaire.attendus) + " · Élém. " +
        fmt(etat.couverture.elementaire.reconnus) + "/" +
        fmt(etat.couverture.elementaire.attendus) + " · Moy. " +
        fmt(etat.couverture.moyen.reconnus) + "/" +
        fmt(etat.couverture.moyen.attendus)]);
    }
    return rows;
  }

  function feuilleDepuisTableau(titre, sousTitre, cycle) {
    var sel = selectionPour(cycle);
    var tab = construireTableau(sel, cycle);
    var s = sexe();
    var cols = tab.cols;
    var aoa = [];
    aoa.push([titre]);
    aoa.push([CFG.INSPECTION || "", CFG.IEF || ""]);
    aoa.push([sousTitre]);
    aoa.push([descriptionFiltres()]);
    aoa.push([]);

    var ind = indicateursFeuille(cycle, sel);
    ind.forEach(function (r) { aoa.push(r); });
    aoa.push([]);

    var ligneEntete = aoa.length;
    aoa.push(cols.map(function (c) { return c.titre; }));
    tab.rows.forEach(function (r) {
      aoa.push(cols.map(function (c) { return valeurExport(r, c, s); }));
    });
    aoa.push(ligneTotalExport(tab, s));

    return { aoa: aoa, cols: cols, entete: ligneEntete,
             ncols: cols.length, kpiHeader: 5, total: aoa.length - 1 };
  }

  function styleFeuille(ws, headerRow, kpiHeaderRow, totalRow) {
    if (!ws || !ws["!ref"]) { return; }
    var range = global.XLSX.utils.decode_range(ws["!ref"]);
    var bordure = {
      top: { style: "thin", color: { rgb: "B7C6D9" } },
      bottom: { style: "thin", color: { rgb: "B7C6D9" } },
      left: { style: "thin", color: { rgb: "B7C6D9" } },
      right: { style: "thin", color: { rgb: "B7C6D9" } }
    };
    for (var R = range.s.r; R <= range.e.r; R++) {
      for (var Cc = range.s.c; Cc <= range.e.c; Cc++) {
        var ref = global.XLSX.utils.encode_cell({ r: R, c: Cc });
        var cell = ws[ref];
        if (!cell) { continue; }
        var st = {
          font: { name: "Calibri", sz: 11, color: { rgb: "1F2937" } },
          alignment: { vertical: "center", wrapText: true },
          border: bordure
        };
        if (R === 0) {
          st.font = { name: "Calibri", sz: 15, bold: true,
                      color: { rgb: "1F4E79" } };
          st.alignment = { horizontal: "center", vertical: "center" };
        } else if (R === headerRow) {
          st.font = { name: "Calibri", sz: 11, bold: true,
                      color: { rgb: "FFFFFF" } };
          st.fill = { patternType: "solid", fgColor: { rgb: "1F4E79" } };
          st.alignment = { horizontal: "center", vertical: "center",
                           wrapText: true };
        } else if (R === kpiHeaderRow) {
          st.font = { name: "Calibri", sz: 11, bold: true,
                      color: { rgb: "1F4E79" } };
          st.fill = { patternType: "solid", fgColor: { rgb: "DCE6F1" } };
          st.alignment = { horizontal: "center", vertical: "center" };
        } else if (R === totalRow) {
          st.font = { name: "Calibri", sz: 11, bold: true,
                      color: { rgb: "1F4E79" } };
          st.fill = { patternType: "solid", fgColor: { rgb: "EAF1F9" } };
        } else if (typeof cell.v === "number") {
          st.alignment = { horizontal: "right", vertical: "center" };
        }
        cell.s = st;
      }
    }
  }

  async function exporterXlsx() {
    var btn = $("tb-xlsx");
    if (btn) { btn.disabled = true; }
    try {
      progres("Chargement du module XLSX…", 10);
      await global.RR.chargerScripts(["assets/vendor/xlsx-js-style.min.js"]);
      if (!global.XLSX || !global.XLSX.utils) {
        throw new Error("Module XLSX indisponible.");
      }

      progres("Construction du classeur…", 45);
      var wb = global.XLSX.utils.book_new();
      var annee = CFG.ANNEE || "";
      var sous = "Année scolaire " + annee + " — édité le " +
                 new Date().toLocaleDateString("fr-FR");
      var feuilles = [
        { nom: "Vue globale", cycle: "global",
          titre: "TABLEAU DE BORD GLOBAL — RAPPORT DE RENTRÉE" },
        { nom: "Préscolaire", cycle: "prescolaire",
          titre: "PRÉSCOLAIRE — RAPPORT GÉNÉRAL DE RENTRÉE" },
        { nom: "Élémentaire", cycle: "elementaire",
          titre: "ÉLÉMENTAIRE — RAPPORT GÉNÉRAL DE RENTRÉE" },
        { nom: "Moyen", cycle: "moyen",
          titre: "MOYEN / COLLÈGE — RAPPORT DE RENTRÉE" },
        { nom: "Secondaire", cycle: "secondaire",
          titre: "SECONDAIRE / LYCÉE — RAPPORT DE RENTRÉE" }
      ];

      feuilles.forEach(function (f) {
        var data = feuilleDepuisTableau(f.titre, sous, f.cycle);
        var ws = global.XLSX.utils.aoa_to_sheet(data.aoa);
        ws["!merges"] = [
          { s: { r: 0, c: 0 }, e: { r: 0, c: Math.max(0, data.ncols - 1) } },
          { s: { r: 1, c: 0 }, e: { r: 1, c: Math.max(0, data.ncols - 1) } },
          { s: { r: 2, c: 0 }, e: { r: 2, c: Math.max(0, data.ncols - 1) } },
          { s: { r: 3, c: 0 }, e: { r: 3, c: Math.max(0, data.ncols - 1) } }
        ];
        ws["!cols"] = data.cols.map(function (c) {
          return { wch: c.w || 14 };
        });
        styleFeuille(ws, data.entete, data.kpiHeader, data.total);
        global.XLSX.utils.book_append_sheet(wb, ws, f.nom);
      });

      progres("Enregistrement du fichier…", 85);
      var nom = "Tableau_Bord_Global_" +
                String(annee || "").replace("/", "-") + ".xlsx";
      global.XLSX.writeFile(wb, nom);
      finProgres();
      message("ok", "<b>Export XLSX terminé : " + esc(nom) + "</b><br>" +
        "5 feuilles : Vue globale, Préscolaire, Élémentaire, Moyen, " +
        "Secondaire. Les filtres actifs ont été appliqués.");
    } catch (e) {
      finProgres();
      message("erreur", "<b>Export impossible.</b> " + esc(e.message));
    } finally {
      if (btn) { btn.disabled = false; }
    }
  }

  /* =======================================================================
     DÉMARRAGE / GARDE-FOU
     ======================================================================= */
  async function demarrer() {
    try {
      if ($("tb-sous")) {
        $("tb-sous").textContent = "Préscolaire · Élémentaire · Moyen & " +
          "Secondaire — " + (CFG.ANNEE || "");
      }

      if (!global.RRdb || !global.RRdb.actif()) {
        message("warn", "<b>Supabase non configuré.</b> Ouvrez cette page " +
          "depuis l'<a href=\"admin.html\">Espace Inspection</a> après avoir " +
          "renseigné <span class='mono'>assets/js/config.js</span>.");
        finProgres();
        return;
      }

      var user = await global.RRdb.utilisateur();
      if (!user) {
        var local = global.location.hostname === "localhost" ||
                    global.location.hostname === "127.0.0.1";
        var aide = local
          ? "Vérifiez que la connexion a été faite sur la même adresse " +
            "(<span class='mono'>http://localhost:…</span> et non " +
            "<span class='mono'>127.0.0.1</span>)."
          : "Connectez-vous d'abord sur <b>ce même site</b> depuis l'" +
            "<a href=\"admin.html\">Espace Inspection</a>, puis revenez ici.";
        message("warn", "<b>Accès réservé.</b> " + aide +
          "<br><span class='petit'>Aucune donnée n'est lue sans session." +
          "</span>");
        finProgres();
        return;
      }

      progres("Chargement des modèles de rapport…", 12);
      await global.RR.chargerScripts([
        "assets/js/rapport-general-prescolaire.js",
        "assets/js/rapport-general-moyen.js"
      ]);
      modele("general-prescolaire");
      modele("general-moyen");

      progres("Lecture des listes officielles…", 22);
      var listesPromise = global.RRdb.chargerListes
        ? global.RRdb.chargerListes().catch(function (e) {
            ajouterErreur("Listes officielles : " + e.message);
            return null;
          })
        : Promise.resolve(null);

      progres("Lecture des rapports…", 34);
      var resultats = await Promise.allSettled([
        global.RRdb.listerComplets("general-prescolaire"),
        global.RRdb.listerComplets("general-elementaire"),
        global.RRdb.listerComplets("general-moyen")
      ]);
      await listesPromise;

      var cles = ["prescolaire", "elementaire", "moyen"];
      var anneeCourante = String(CFG.ANNEE || "");
      resultats.forEach(function (res, i) {
        if (res.status === "fulfilled") {
          var liste = res.value || [];
          etat.rapports[cles[i]] = liste.filter(function (l) {
            if (!anneeCourante || !l.annee ||
                String(l.annee) === anneeCourante) {
              return true;
            }
            etat.ignoresAnnee++;
            return false;
          });
        } else {
          ajouterErreur("Lecture " + cles[i] + " : " +
            (res.reason && res.reason.message ? res.reason.message : res.reason));
        }
      });

      progres("Préparation du tableau de bord…", 72);
      construireRecords();
      construireCouverture();

      if (!etat.records.length) {
        var msgVide = "<b>Aucun rapport à afficher.</b> Déposez d'abord " +
          "des rapports depuis l'<a href=\"admin.html\">Espace Inspection</a>.";
        if (etat.ignoresAnnee) {
          msgVide += " <span class='petit'>" + fmt(etat.ignoresAnnee) +
            " rapport(s) d'une autre année scolaire ignoré(s).</span>";
        }
        if (etat.erreurs.length) {
          msgVide += "<br><span class='petit'>" +
            esc(etat.erreurs.join(" · ")) + "</span>";
        }
        message("info", msgVide);
        finProgres();
        return;
      }

      etat.pret = true;
      $("tb-zone").style.display = "";
      initialiserFiltres();

      var total = etat.records.length;
      var resume = "<b>" + fmt(compterSources(etat.records)) +
        " rapport(s) lu(s)</b> : " +
        fmt(etat.rapports.prescolaire.length) + " préscolaire · " +
        fmt(etat.rapports.elementaire.length) + " élémentaire · " +
        fmt(etat.rapports.moyen.length) + " moyen & secondaire.";
      var alertes = etat.erreurs.slice();
      if (etat.ignoresAnnee) {
        alertes.push(fmt(etat.ignoresAnnee) + " rapport(s) d’une autre année " +
          "scolaire ignoré(s) — année affichée : " + (CFG.ANNEE || "—") + ".");
      }
      var hors = 0;
      ["prescolaire", "elementaire", "moyen"].forEach(function (c) {
        var cv = etat.couverture[c];
        if (cv) { hors += num(cv.horsListe); }
      });
      if (hors) {
        alertes.push(fmt(hors) + " rapport(s) hors liste officielle : " +
          "ils restent affichés mais ne sont pas comptés dans la couverture.");
      }
      if (alertes.length) {
        message("warn", resume + "<br><span class='petit'>" +
          esc(alertes.join(" · ")) + "</span>");
      } else {
        message("ok", resume + " Cliquez sur un onglet pour comparer les " +
          "cycles ; l’export XLSX reprend les filtres actifs.");
      }

      var dataMsg = $("tb-msg-data");
      if (dataMsg) {
        var notes = [];
        if (total !== compterSources(etat.records)) {
          notes.push("Les rapports moyen et secondaire partagent le même " +
            "établissement : le personnel n’est compté qu’une fois dans la " +
            "vue globale.");
        }
        if (etat.erreurs.length) {
          notes.push("Certains rapports n’ont pas pu être normalisés : " +
            etat.erreurs.join(" · "));
        }
        if (notes.length) {
          dataMsg.className = "bandeau warn mt";
          dataMsg.innerHTML = esc(notes.join(" "));
          dataMsg.style.display = "";
        } else {
          dataMsg.className = "bandeau info mt";
          dataMsg.innerHTML = "Préscolaire : rapport général uniquement " +
            "(le succinct est exclu). Le personnel moyen/secondaire est " +
            "commun à l’établissement et compté une fois dans la vue globale.";
          dataMsg.style.display = "";
        }
      }

      progres("Affichage…", 90);
      rendre();
      finProgres();
    } catch (e) {
      finProgres();
      message("erreur", "<b>Impossible de charger le tableau de bord.</b> " +
        esc(e.message));
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", demarrer);
  } else {
    demarrer();
  }

}(window));
