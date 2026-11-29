/* =========================================================================
   rapport.js — Générateur HTML du rapport officiel (7 pages A4 PAYSAGE)
   Mise en page fidèle du modèle administratif papier.
   Chaque page est isolée dans <div class="pdf-page"> (275 x 194 mm),
   ce qui garantit qu'aucune section n'est jamais coupée.
   ========================================================================= */
(function (global) {
  "use strict";

  var R = global.RR = global.RR || {};
  var CFG = global.RR_CONFIG || {};

  /* -----------------------------------------------------------------------
     AIDE-MEMOIRE
     ----------------------------------------------------------------------- */
  /* Échappe aussi l'apostrophe : elle sert de délimiteur d'attribut
     (data-nom='…' dans admin.html) et ne doit jamais le rompre. */
  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function p2(n) { return esc(R.pad2(n)); }
  function u(s) { return esc(String(s === null || s === undefined ? "" : s)); }
  function raw(v) { return u(v); }

  /** Réponse d'observation : texte saisi ou « R.A.S ». */
  function obs(v) {
    var s = String(v === null || v === undefined ? "" : v).trim();
    return esc(s || "R.A.S");
  }

  /** Remplit un tableau jusqu'à « min » lignes vides numérotées. */
  function blankRows(count, min, cols, numCol) {
    var out = "";
    for (var i = count; i < min; i++) {
      out += '<tr><td class="c">' + (i + 1) + '</td>' +
             '<td colspan="' + (cols - 1) + '">&nbsp;</td></tr>';
      if (numCol) { /* colonne N° toujours présente */ }
    }
    return out;
  }

  /** Lignes vides sans numérotation (manuels, matériel…). */
  function emptyRows(count, min, cols) {
    var out = "";
    for (var i = count; i < min; i++) {
      out += '<tr><td>&nbsp;</td>' +
             new Array(cols).join('<td></td>') + "</tr>";
    }
    return out;
  }

  /* -----------------------------------------------------------------------
     EN-TÊTE OFFICIEL (page 1)
     ----------------------------------------------------------------------- */
  /* Si le fichier CFG.LOGO est absent (mauvais chemin, site hors-ligne…),
     on retombe sur le bloc « LOGO MEN » au lieu d'une image cassée. */
  function logoManquant(img) {
    if (!img || !img.parentNode) { return; }
    var d = document.createElement("div");
    d.className = "logo-box";
    d.innerHTML = "LOGO<br>MEN";
    img.parentNode.replaceChild(d, img);
  }
  global.RRlogoManquant = logoManquant;

  /* Drapeau CSS par défaut (3 bandes + étoile), réutilisé par le repli. */
  function drapeauCSS() {
    return '<table class="drapeau"><tr>' +
      '<td class="d1"></td><td class="d2">*</td><td class="d3"></td>' +
      '</tr></table>';
  }

  /* Si le fichier CFG.DRAPEAU est absent, on retombe sur le drapeau
     dessiné en CSS au lieu d'une image cassée. */
  function drapeauManquant(img) {
    if (!img || !img.parentNode) { return; }
    var d = document.createElement("div");
    d.innerHTML = drapeauCSS();
    img.parentNode.replaceChild(d.firstChild, img);
  }
  global.RRdrapeauKo = drapeauManquant;

  function entete(ctx) {
    var logo = CFG.LOGO
      ? '<img class="logo-img" src="' + esc(CFG.LOGO) + '" alt="Logo"' +
        ' onerror="window.RRlogoManquant(this)">'
      : '<div class="logo-box">LOGO<br>MEN</div>';
    var drapeau = CFG.DRAPEAU
      ? '<img class="drapeau-img" src="' + esc(CFG.DRAPEAU) + '"' +
        ' alt="Drapeau du Sénégal" onerror="window.RRdrapeauKo(this)">'
      : drapeauCSS();
    return '' +
'<table class="entete"><tr>' +
  '<td style="width:70px;">' + drapeau + '</td>' +
  '<td class="titre-officiel">' +
    '<div class="rep">RÉPUBLIQUE DU SÉNÉGAL</div>' +
    '<div class="devis">Un Peuple - Un But - Une Foi</div>' +
    '<div class="niv">' + u(ctx.insp.ministere) + '</div>' +
    '<div class="niv">' + u(ctx.insp.inspection) + '</div>' +
    '<div class="niv">' + u(ctx.insp.ief) + '</div>' +
  '</td>' +
  '<td style="width:80px; text-align:right;">' + logo + '</td>' +
'</tr></table>' +
'<div class="titre-rapport">RAPPORT GÉNÉRAL DE RENTRÉE ÉLÉMENTAIRE ' +
  u(ctx.meta.annee) + '</div>';
  }

  /* -----------------------------------------------------------------------
     PAGE 1 : EN-TÊTE + A + B + C + D
     ----------------------------------------------------------------------- */
  /* Une cellule = une paire « libellé : valeur ».
     La valeur démarre donc toujours immédiatement après les deux-points de
     SON libellé (plus de colonne partagée ⇒ plus de blanc parasite).
     Le trait de saisie est porté par la cellule ; un fond blanc sous le
     libellé le masque, exactement comme sur le modèle papier. */
  function paire(lbl, val, span) {
    return '<td class="paire"' + (span > 1 ? ' colspan="' + span + '"' : '') +
      '><span class="lbl">' + u(lbl) + '</span> ' +
      '<span class="val">' + u(val) + '</span></td>';
  }

  function page1(ctx) {
    var a = ctx.a, b = ctx.b, c = ctx.c, d = ctx.d;

    var html = entete(ctx);

    /* ---- A. Identification ---- */
    html +=
'<h2 class="section">A. &nbsp; IDENTIFICATION DE L\'ÉCOLE</h2>' +
'<table class="kv">' +
  '<tr>' +
    paire('Nom de l\'école :', a.nom_ecole) +
    paire('Statut :', a.statut) +
    paire('Date de création :', a.date_creation) +
  '</tr>' +
  '<tr>' +
    paire('Commune de :', a.commune) +
    paire('District de :', a.district) +
    paire('CODEC de :', a.codec) +
  '</tr>' +
  '<tr>' +
    paire('Villages polarisés :', a.villages_polarises, 2) +
    paire('Langue nationale :', a.langue_nationale) +
  '</tr>' +
'</table>';

    /* ---- B. Classes pédagogiques ---- */
    html +=
'<h2 class="section">B. &nbsp; SITUATION DES CLASSES PÉDAGOGIQUES</h2>' +
'<table class="grid">' +
  '<tr>' +
    '<th style="width:25%;">Nombre de cours</th>' +
    '<th style="width:25%;">Nombre de classes simples</th>' +
    '<th style="width:25%;">Nombre de CMG</th>' +
    '<th style="width:25%;">Nombre de CDF</th>' +
  '</tr>' +
  '<tr>' +
    '<td class="n">' + p2(b.nb_cours) + '</td>' +
    '<td class="n">' + p2(b.nb_classes_simples) + '</td>' +
    '<td class="n">' + p2(b.nb_cmg) + '</td>' +
    '<td class="n">' + p2(b.nb_cdf) + '</td>' +
  '</tr>' +
'</table>' +
'<div class="ligne"><span class="lbl">Cours jumelés — CMG (multi-grades) :</span> ' +
  '<span class="souligne">' + u(b.cours_jumeles_cmg) + '</span></div>' +
'<div class="ligne"><span class="lbl">Classes double flux :</span> ' +
  '<span class="souligne">' + u(b.cours_jumeles_cdf) + '</span></div>';

    /* ---- C. Classes physiques ---- */
    html +=
'<h2 class="section">C. &nbsp; SITUATION DES CLASSES PHYSIQUES</h2>' +
'<table class="grid">' +
  '<tr>' +
    '<th colspan="4" style="border-bottom:0.7pt solid #000;">SALLES DE CLASSE EN DUR</th>' +
    '<th rowspan="2">UTILISÉES</th>' +
    '<th rowspan="2">NON UTILISÉES</th>' +
    '<th rowspan="2">ABRIS<br>PROVISOIRES</th>' +
    '<th rowspan="2">A réhabiliter</th>' +
  '</tr>' +
  '<tr>' +
    '<th>BONNES</th><th>ACCEPTABLES</th><th>MAUVAISES</th><th>TOTALE</th>' +
  '</tr>' +
  '<tr>' +
    '<td class="n">' + p2(c.salles_bonnes) + '</td>' +
    '<td class="n">' + p2(c.salles_acceptables) + '</td>' +
    '<td class="n">' + p2(c.salles_mauvaises) + '</td>' +
    '<td class="n">' + p2(c.salles_totale) + '</td>' +
    '<td class="n">' + p2(c.salles_utilisees) + '</td>' +
    '<td class="n">' + p2(c.salles_non_utilisees) + '</td>' +
    '<td class="n">' + p2(c.abris_provisoires) + '</td>' +
    '<td class="n">' + p2(c.a_rehabiliter) + '</td>' +
  '</tr>' +
'</table>' +
'<div class="ligne"><span class="lbl">Nombre de classes en cours de construction ou inachevées :</span> ' +
  '<span class="souligne">' + p2(c.cours_construction) + '</span></div>' +
'<div class="ligne"><span class="lbl">Pour les classes en cours de construction ou inachevées, ' +
  'préciser le programme et l\'année :</span> ' +
  '<span class="souligne">' + u(c.programme_construction) + '</span></div>';

    /* ---- D. Directeur ---- */
    html +=
'<h2 class="section">D. &nbsp; RENSEIGNEMENTS SUR LE DIRECTEUR</h2>' +
'<table class="kv">' +
  '<tr>' +
    paire('Prénom et Nom :', d.prenom_nom) +
    paire('Grade :', d.grade) +
    paire('Matricule :', d.matricule) +
  '</tr>' +
  '<tr>' +
    paire('Date et lieu de naissance :', d.date_naissance + ' à ' + d.lieu_naissance) +
    paire('Diplôme Acad. :', d.diplome_academique) +
    paire('Diplôme Prof. :', d.diplome_professionnel) +
  '</tr>' +
  '<tr>' +
    paire('Date d\'entrée dans l\'enseignement :', d.date_entree_enseignement) +
    paire('Date d\'affectation à l\'école :', d.date_affectation) +
    paire('Statut :', d.statut_directeur) +
  '</tr>' +
  '<tr>' +
    paire('Références de l\'acte d\'affectation :', d.references_affectation) +
    paire('Position (Charge : Titulaire de classe) :', d.position) +
    paire('Déchargé :', d.decharge) +
  '</tr>' +
  '<tr>' +
    paire('Numéro de contact :', d.telephone1) +
    paire('Numéro (2ème possible) :', d.telephone2) +
    paire('Numéro WhatsApp :', d.whatsapp) +
  '</tr>' +
'</table>';

    return html;
  }

  /* -----------------------------------------------------------------------
     PAGE 2 : E + F + G
     ----------------------------------------------------------------------- */
  function page2(ctx) {
    var e = ctx.e, f = ctx.f, g = ctx.g;

    var html =
'<h2 class="section">E. &nbsp; SITUATION DES OUVRAGES ANNEXES</h2>' +
'<div class="ligne">' +
  '<span class="lbl">Existence de toilettes :</span> <span class="souligne">' + u(e.toilettes) + '</span>' +
  ' : <span class="lbl">Nombre de blocs :</span> <span class="souligne">' + p2(e.nb_blocs) + '</span>' +
  ' : <span class="lbl">Nombre de cabines :</span> <span class="souligne">' + p2(e.nb_cabines) + '</span>' +
  ' : <span class="lbl">Fonctionnelles :</span> <span class="souligne">' + p2(e.cabines_fonctionnelles) + '</span>' +
  ' : <span class="lbl">Non fonctionnelles :</span> <span class="souligne">' + p2(e.cabines_non_fonctionnelles) + '</span>' +
  ' : <span class="lbl">Bailleur :</span> <span class="souligne">' + u(e.bailleur_toilettes) + '</span>' +
'</div>' +
'<div class="ligne">' +
  '<span class="lbl">Existence d\'un point d\'eau :</span> <span class="souligne">' + u(e.point_eau) + '</span>' +
  ' : <span class="lbl">Robinet :</span> <span class="souligne">' + p2(e.nb_robinets) + '</span>' +
  ' : <span class="lbl">Etat :</span> <span class="souligne">' + u(e.etat_point_eau) + '</span>' +
  ' : <span class="lbl">Bailleur :</span> <span class="souligne">' + u(e.bailleur_point_eau) + '</span>' +
  ' : <span class="lbl">Puits :</span> <span class="souligne">' + u(e.puits) + '</span>' +
  ' : <span class="lbl">Etat :</span> <span class="souligne">' + u(e.etat_puits) + '</span>' +
  ' : <span class="lbl">Bailleur :</span> <span class="souligne">' + u(e.bailleur_puits) + '</span>' +
'</div>' +
'<div class="ligne">' +
  '<span class="lbl">Senelec :</span> <span class="souligne">' + u(e.senelec) + '</span>' +
  ' : <span class="lbl">Etat des installations :</span> <span class="souligne">' + u(e.etat_electricite) + '</span>' +
  ' : <span class="lbl">Plaques solaires :</span> <span class="souligne">' + u(e.plaques_solaires) + '</span>' +
  ' : <span class="lbl">Etat :</span> <span class="souligne">' + u(e.etat_plaques_solaires) + '</span>' +
  ' : <span class="lbl">Groupe électrogène :</span> <span class="souligne">' + u(e.groupe_electrogene) + '</span>' +
  ' : <span class="lbl">Etat :</span> <span class="souligne">' + u(e.etat_groupe_electrogene) + '</span>' +
'</div>' +
'<div class="ligne">' +
  '<span class="lbl">L\'école dispose-t-elle d\'une connexion internet ?</span> ' +
  '<span class="souligne">' + u(e.internet) + '</span>' +
  ' : <span class="lbl">Préciser si l\'école bénéficie d\'un modem wifi du MEN :</span> ' +
  '<span class="souligne">' + u(e.modem_wifi_men) + '</span>' +
'</div>' +
'<div class="ligne">' +
  '<span class="lbl">Bureau :</span> <span class="souligne">' + u(e.bureau) + '</span>' +
  ' : <span class="lbl">Bailleur :</span> <span class="souligne">' + u(e.bailleur_bureau) + '</span>' +
  '&nbsp;&nbsp;' +
  '<span class="lbl">Magasin :</span> <span class="souligne">' + u(e.magasin) + '</span>' +
  ' : <span class="lbl">Bailleur :</span> <span class="souligne">' + u(e.bailleur_magasin) + '</span>' +
'</div>' +
'<div class="ligne">' +
  '<span class="lbl">Clôture :</span> <span class="souligne">' + u(e.cloture) + '</span>' +
  ' : <span class="lbl">Bailleur :</span> <span class="souligne">' + u(e.bailleur_cloture) + '</span>' +
  '&nbsp;&nbsp;' +
  '<span class="lbl">Cuisine :</span> <span class="souligne">' + u(e.cuisine) + '</span>' +
  ' : <span class="lbl">Bailleur :</span> <span class="souligne">' + u(e.bailleur_cuisine) + '</span>' +
'</div>' +
'<div class="ligne">' +
  '<span class="lbl">Logement :</span> <span class="souligne">' + u(e.logement) + '</span>' +
  ' : <span class="lbl">Bailleur :</span> <span class="souligne">' + u(e.bailleur_logement) + '</span>' +
'</div>';

    /* ---- F ---- */
    html +=
'<h2 class="section">F. &nbsp; ACTIVITÉS PÉRI ET PARA SCOLAIRES</h2>' +
'<div class="ligne">' +
  '<span class="lbl">1 &nbsp; L\'école dispose-t-elle d\'un CGE fonctionnel ?</span> ' +
  '<span class="souligne">' + u(f.cge) + '</span><br>' +
  '<span class="lbl">&nbsp;&nbsp;&nbsp;&nbsp;Si oui préciser la date de la mise en place du bureau ' +
  'dont le mandat est en cours :</span> ' +
  '<span class="souligne">' + u(f.cge_date_mise_en_place) + '</span><br>' +
  '<span class="lbl">&nbsp;&nbsp;&nbsp;&nbsp;Le président :</span> ' +
  '<span class="souligne">' + u(f.cge_president) + '</span> ' +
  '<span class="lbl">Tél :</span> <span class="souligne">' + u(f.cge_tel) + '</span> ' +
  '<span class="lbl">&nbsp;&nbsp;A-t-il fait déjà deux mandats consécutifs ?</span> ' +
  '<span class="souligne">' + u(f.cge_deux_mandats) + '</span>' +
'</div>' +
'<div class="ligne">' +
  '<span class="lbl">2 &nbsp; L\'école est-elle concernée par un autre programme intervenant ' +
  'dans le secteur éducatif ? (PASED, RELIT, PAIRE L\'ÉCOLE, PAAME)&nbsp;:</span> ' +
  '<span class="souligne">' + u(f.programmes_intervenants) + '</span>' +
  (f.programmes_intervenants_preciser
    ? '<br>&nbsp;&nbsp;&nbsp;&nbsp;<span class="souligne">' +
      u(f.programmes_intervenants_preciser) + '</span>'
    : "") +
'</div>' +
'<div class="ligne">' +
  '<span class="lbl">3 &nbsp; L\'école dispose-t-elle :</span><br>' +
  '&nbsp;&nbsp;&nbsp;&nbsp;- d\'une cantine scolaire ? <span class="souligne">' + u(f.cantine) + '</span>' +
  '&nbsp;&nbsp;<span class="lbl">Bailleur :</span> <span class="souligne">' + u(f.bailleur_cantine) + '</span><br>' +
  '&nbsp;&nbsp;&nbsp;&nbsp;- d\'une coopérative scolaire ? <span class="souligne">' + u(f.cooperative) + '</span><br>' +
  '&nbsp;&nbsp;&nbsp;&nbsp;- d\'un jardin scolaire ? <span class="souligne">' + u(f.jardin) + '</span>' +
  '&nbsp;&nbsp;<span class="lbl">Bailleur :</span> <span class="souligne">' + u(f.bailleur_jardin) + '</span><br>' +
  '&nbsp;&nbsp;&nbsp;&nbsp;- d\'un champ communautaire ? <span class="souligne">' + u(f.champ_communaute) + '</span><br>' +
  '&nbsp;&nbsp;&nbsp;&nbsp;- d\'une mallette pédagogique ? <span class="souligne">' + u(f.mallette_pedagogique) + '</span>' +
  '&nbsp;&nbsp;<span class="lbl">Nbre :</span> <span class="souligne">' + p2(f.nb_mallettes) + '</span><br>' +
  '&nbsp;&nbsp;&nbsp;&nbsp;- d\'une bibliothèque ? <span class="souligne">' + u(f.bibliotheque) + '</span><br>' +
  '&nbsp;&nbsp;&nbsp;&nbsp;- d\'un terrain de sport ? <span class="souligne">' + u(f.terrain_sport) + '</span><br>' +
  '&nbsp;&nbsp;&nbsp;&nbsp;- d\'une boîte pharmacie ? <span class="souligne">' + u(f.boite_pharmacie) + '</span>' +
'</div>';

    /* ---- G ---- */
    html +=
'<h2 class="section">G. &nbsp; OBSERVATIONS DU DIRECTEUR</h2>' +
'<div class="obs"><span class="num">1 &nbsp; Sur le plan matériel :</span> ' +
  '<span class="reponse">' + obs(g.obs_materiel) + '</span></div>' +
'<div class="obs"><span class="num">2 &nbsp; Sur le plan du personnel :</span> ' +
  '<span class="reponse">' + obs(g.obs_personnel) + '</span></div>' +
'<div class="obs"><span class="num">3 &nbsp; Sur le plan pédagogique :</span> ' +
  '<span class="reponse">' + obs(g.obs_pedagogique) + '</span></div>';

    return html;
  }

  /* -----------------------------------------------------------------------
     PAGE 3 : H (double-flux) + I (multigrades)
     ----------------------------------------------------------------------- */
  function page3(ctx) {
    var df = ctx.double_flux || [];
    var mg = ctx.multigrades || [];
    var tot = ctx.multigrades_total || {
      nb_classes: 0,
      gp1_g: 0, gp1_f: 0, gp1_t: 0,
      gp2_g: 0, gp2_f: 0, gp2_t: 0,
      gp12_g: 0, gp12_f: 0, gp12_t: 0
    };

    var html = '<div class="p3-stats">';

    /* ---- H. Double-flux ---- */
    html +=
'<h2 class="p3-titre">' +
  '<span class="p3-lettre">H.</span> CLASSES DOUBLE-FLUX ' +
  '<span class="p3-note">(toutes les cohortes réunies)</span>' +
'</h2>' +
'<div class="p3-soustitre">Statistiques :</div>' +
'<table class="grid p3-df"><colgroup>';
    df.forEach(function () { html += '<col style="width:4.1667%;">'; });
    html += '</colgroup><tr>';
    df.forEach(function (d) {
      html += '<th colspan="4" class="cat">' + u(d.niveau) + '</th>';
    });
    html += '</tr><tr>';
    df.forEach(function () {
      html += '<th>Nb Cl</th><th>G</th><th>F</th><th>T</th>';
    });
    html += '</tr><tr>';
    df.forEach(function (d) {
      html += '<td class="n">' + p2(d.nb_classes) + '</td>' +
              '<td class="n">' + p2(d.g) + '</td>' +
              '<td class="n">' + p2(d.f) + '</td>' +
              '<td class="n">' + p2(d.t) + '</td>';
    });
    html += '</tr></table>';

    /* ---- I. Multigrades ---- */
    html +=
'<h2 class="p3-titre p3-mt">' +
  '<span class="p3-lettre">I.</span> CLASSES MULTIGRADES' +
'</h2>' +
'<div class="p3-soustitre">Statistiques</div>' +
'<table class="grid p3-mg"><colgroup>' +
  '<col style="width:9%"><col style="width:8%">';
    mg.forEach(function () { html += '<col style="width:5%">'; });
    html += '<col style="width:8%"></colgroup>' +
'<tr>' +
  '<th rowspan="2" colspan="2" class="cat">' +
    'Nombre de classes et effectifs des groupes pédagogiques (GP)</th>' +
  '<th colspan="3" class="cat">Combinaisons d\'étapes</th>' +
  '<th colspan="2" class="cat">Combinaisons contigües</th>' +
  '<th colspan="10" class="cat">Combinaisons éloignées</th>' +
  '<th rowspan="2" class="cat">TOTAL</th>' +
'</tr><tr>';
    mg.forEach(function (m) {
      html += '<th>' + u(m.combinaison) + '</th>';
    });
    html += '</tr>';

    /* Nombre de classes */
    html += '<tr><td colspan="2" class="p3-lbl">Nombre de classes</td>';
    mg.forEach(function (m) {
      html += '<td class="n">' + p2(m.nb_classes) + '</td>';
    });
    html += '<td class="n">' + p2(tot.nb_classes) + '</td></tr>';

    /* Bloc GP1 / GP2 / total GP1+GP2 */
    function bloc(titre, prefixe) {
      var out = '<tr><td rowspan="3" class="p3-cat">' + titre + '</td>' +
                '<td class="p3-lbl">Garçons</td>';
      mg.forEach(function (m) {
        out += '<td class="n">' + p2(m[prefixe + "_g"]) + '</td>';
      });
      out += '<td class="n">' + p2(tot[prefixe + "_g"]) + '</td></tr>' +
             '<tr><td class="p3-lbl">Filles</td>';
      mg.forEach(function (m) {
        out += '<td class="n">' + p2(m[prefixe + "_f"]) + '</td>';
      });
      out += '<td class="n">' + p2(tot[prefixe + "_f"]) + '</td></tr>' +
             '<tr><td class="p3-lbl">Total</td>';
      mg.forEach(function (m) {
        out += '<td class="n">' + p2(m[prefixe + "_t"]) + '</td>';
      });
      out += '<td class="n">' + p2(tot[prefixe + "_t"]) + '</td></tr>';
      return out;
    }
    html += bloc("Effectif GP1", "gp1") +
            bloc("Effectif GP2", "gp2") +
            bloc("Effectif total GP1 et GP2", "gp12");

    html += '</table></div>';
    return html;
  }

  /* -----------------------------------------------------------------------
     PAGE 4 : J (personnel + suppléants + malades + récapitulation)
     ----------------------------------------------------------------------- */
  var PERS_HEAD =
'<tr>' +
  '<th style="width:3%;">N°</th>' +
  '<th style="width:11%;">PRÉNOM</th>' +
  '<th style="width:11%;">NOM</th>' +
  '<th style="width:6%;">GRADE</th>' +
  '<th style="width:11%;">Matricule</th>' +
  '<th style="width:9%;">Discipline</th>' +
  '<th style="width:7%;">DIPL.<br>ACAD.</th>' +
  '<th style="width:7%;">DIPL.<br>PROF.</th>' +
  '<th style="width:11%;">Date d\'entrée<br>enseignement</th>' +
  '<th style="width:11%;">Date affectation<br>à l\'école</th>' +
  '<th style="width:6%;">Cours tenu</th>' +
  '<th style="width:7%;">Contact</th>' +
'</tr>';

  function persRow(p) {
    return '<tr>' +
      '<td class="c">' + p.num + '</td>' +
      '<td>' + u(p.prenom) + '</td>' +
      '<td>' + u(p.nom) + '</td>' +
      '<td class="c">' + u(p.grade) + '</td>' +
      '<td class="c">' + u(p.matricule) + '</td>' +
      '<td class="c">' + u(p.discipline) + '</td>' +
      '<td class="c">' + u(p.diplome_acad) + '</td>' +
      '<td class="c">' + u(p.diplome_prof) + '</td>' +
      '<td class="c">' + u(p.date_entree) + '</td>' +
      '<td class="c">' + u(p.date_affectation) + '</td>' +
      '<td class="c">' + u(p.cours_tenu) + '</td>' +
      '<td class="c">' + u(p.contact) + '</td>' +
    '</tr>';
  }

  function persTable(list, min) {
    var html = '<table class="grid ultracompact">' + PERS_HEAD;
    list.forEach(function (p) { html += persRow(p); });
    html += blankRows(list.length, min, 12);
    html += '</table>';
    return html;
  }

  function page4(ctx) {
    var rf = ctx.recap_fr || {};
    var ra = ctx.recap_ar || {};
    var re = ctx.recap_en || {};

    var html =
'<h2 class="section">J. &nbsp; SITUATION DU PERSONNEL ENSEIGNANT ' +
  '<span style="font-size:7.5pt; font-style:italic; text-decoration:none;">' +
  '(Inscrire le Directeur et mettre le cours qu\'il tient ou préciser s\'il est déchargé)</span>' +
'</h2>' +
persTable(ctx.personnel, 19) +
'<h2 class="section plain tight">SUPPLÉANTS</h2>' +
persTable(ctx.suppleants, 3) +
'<h2 class="section plain tight">MALADES / CONGÉS DE MATERNITÉ</h2>' +
persTable(ctx.malades, 3) +
'<h2 class="section plain tight">RÉCAPITULATION ' +
  '<span style="font-size:7.5pt; font-style:italic;">(Prendre en compte le Directeur)</span>' +
'</h2>' +
'<table class="grid ultracompact recap-pers">' +
  '<tr>' +
    '<th colspan="9" class="cat" style="border-right:1.2pt solid #000;">FRANÇAIS</th>' +
    '<th colspan="9" class="cat" style="border-right:1.2pt solid #000;">ARABE</th>' +
    '<th colspan="9" class="cat">ANGLAIS</th>' +
  '</tr>' +
  '<tr>' +
    '<th colspan="3" class="cat plain" style="border-right:0.7pt solid #000;">INSTITUTEURS</th>' +
    '<th colspan="3" class="cat plain" style="border-right:0.7pt solid #000;">INSTITUTEURS ADJOINTS</th>' +
    '<th colspan="3" class="cat plain" style="border-right:1.2pt solid #000;">MAÎTRES CONTRACTUELS</th>' +
    '<th colspan="3" class="cat plain" style="border-right:0.7pt solid #000;">INSTITUTEURS</th>' +
    '<th colspan="3" class="cat plain" style="border-right:0.7pt solid #000;">INSTITUTEURS ADJOINTS</th>' +
    '<th colspan="3" class="cat plain" style="border-right:1.2pt solid #000;">MAÎTRES CONTRACTUELS</th>' +
    '<th colspan="3" class="cat plain" style="border-right:0.7pt solid #000;">INSTITUTEURS</th>' +
    '<th colspan="3" class="cat plain" style="border-right:0.7pt solid #000;">INSTITUTEURS ADJOINTS</th>' +
    '<th colspan="3" class="cat plain">MAÎTRES CONTRACTUELS</th>' +
  '</tr>' +
  '<tr>' +
    '<th>H</th><th>F</th><th style="border-right:0.7pt solid #000;">T</th>' +
    '<th>H</th><th>F</th><th style="border-right:0.7pt solid #000;">T</th>' +
    '<th>H</th><th>F</th><th style="border-right:1.2pt solid #000;">T</th>' +
    '<th>H</th><th>F</th><th style="border-right:0.7pt solid #000;">T</th>' +
    '<th>H</th><th>F</th><th style="border-right:0.7pt solid #000;">T</th>' +
    '<th>H</th><th>F</th><th style="border-right:1.2pt solid #000;">T</th>' +
    '<th>H</th><th>F</th><th style="border-right:0.7pt solid #000;">T</th>' +
    '<th>H</th><th>F</th><th style="border-right:0.7pt solid #000;">T</th>' +
    '<th>H</th><th>F</th><th>T</th>' +
  '</tr>' +
  '<tr>' +
    '<td class="n">' + p2(rf.inst_h) + '</td>' +
    '<td class="n">' + p2(rf.inst_f) + '</td>' +
    '<td class="n" style="border-right:0.7pt solid #000;">' + p2(rf.inst_t) + '</td>' +
    '<td class="n">' + p2(rf.inst_adj_h) + '</td>' +
    '<td class="n">' + p2(rf.inst_adj_f) + '</td>' +
    '<td class="n" style="border-right:0.7pt solid #000;">' + p2(rf.inst_adj_t) + '</td>' +
    '<td class="n">' + p2(rf.mc_h) + '</td>' +
    '<td class="n">' + p2(rf.mc_f) + '</td>' +
    '<td class="n" style="border-right:1.2pt solid #000;">' + p2(rf.mc_t) + '</td>' +
    '<td class="n">' + p2(ra.arabe_inst_h) + '</td>' +
    '<td class="n">' + p2(ra.arabe_inst_f) + '</td>' +
    '<td class="n" style="border-right:0.7pt solid #000;">' + p2(ra.arabe_inst_t) + '</td>' +
    '<td class="n">' + p2(ra.arabe_inst_adj_h) + '</td>' +
    '<td class="n">' + p2(ra.arabe_inst_adj_f) + '</td>' +
    '<td class="n" style="border-right:0.7pt solid #000;">' + p2(ra.arabe_inst_adj_t) + '</td>' +
    '<td class="n">' + p2(ra.arabe_mc_h) + '</td>' +
    '<td class="n">' + p2(ra.arabe_mc_f) + '</td>' +
    '<td class="n" style="border-right:1.2pt solid #000;">' + p2(ra.arabe_mc_t) + '</td>' +
    '<td class="n">' + p2(re.anglais_inst_h) + '</td>' +
    '<td class="n">' + p2(re.anglais_inst_f) + '</td>' +
    '<td class="n" style="border-right:0.7pt solid #000;">' + p2(re.anglais_inst_t) + '</td>' +
    '<td class="n">' + p2(re.anglais_inst_adj_h) + '</td>' +
    '<td class="n">' + p2(re.anglais_inst_adj_f) + '</td>' +
    '<td class="n" style="border-right:0.7pt solid #000;">' + p2(re.anglais_inst_adj_t) + '</td>' +
    '<td class="n">' + p2(re.anglais_mc_h) + '</td>' +
    '<td class="n">' + p2(re.anglais_mc_f) + '</td>' +
    '<td class="n">' + p2(re.anglais_mc_t) + '</td>' +
  '</tr>' +
'</table>';

    return html;
  }

  /* -----------------------------------------------------------------------
     PAGE 5 : K effectifs + L handicapés + M mobiliers
     ----------------------------------------------------------------------- */
  function page5(ctx) {
    var t = ctx.effectifs_total || { cours: "TOTAL" };
    var th = ctx.handicaps_total || { cours: "TOTAL" };

    var groupesEff = ["eff", "pass", "red", "te", "ts", "sans_etat"];
    var titresEff = [
      "EFFECTIF", "PASSANTS", "REDOUBLANTS", "TRANSFERTS ENTRANTS",
      "TRANSFERTS SORTANTS",
      "Nbre d'élèves qui n'ont<br>pas de pièces d'état civil"
    ];
    var categoriesHand = [
      ["mot", "HANDICAPÉS<br>MOTEUR"],
      ["nv", "ÉLÈVES<br>NON-VOYANTS"],
      ["mv", "ÉLÈVES<br>MALVOYANTS"],
      ["sd", "ÉLÈVES<br>SOURDS"],
      ["me", "ÉLÈVES<br>MALENTENDANTS"],
      ["di", "DÉFICIENTS<br>INTELLECTUELS"],
      ["aut", "ÉLÈVES<br>AUTISTES"],
      ["poly", "ÉLÈVES<br>POLYHANDICAPÉS"]
    ];

    function celluleT(r, pre, derniere) {
      return '<td class="n">' + p2(r[pre + "_g"]) + "</td>" +
             '<td class="n">' + p2(r[pre + "_f"]) + "</td>" +
             '<td class="n"' + (derniere ? ' style="border-right:1.2pt solid #000;"' : "") +
             ">" + p2(r[pre + "_t"]) + "</td>";
    }

    function ligne(r, prefixes, avecNb) {
      var out = '<td class="c">' + u(r.cours) + "</td>";
      if (avecNb) {
        out += '<td class="n">' + (r.nb_classes || 0) + "</td>";
      }
      prefixes.forEach(function (pre, i) {
        out += celluleT(r, pre, i < prefixes.length - 1);
      });
      return out;
    }

    var html = '<div class="elem-p5">';

    /* ---- K. Situation des effectifs ---- */
    html +=
'<h2 class="section">K. &nbsp; SITUATION DES EFFECTIFS</h2>' +
'<table class="grid p5-eff">' +
  "<tr>" +
    '<th rowspan="2" style="width:6%;">COURS</th>' +
    '<th rowspan="2" style="width:5%;">NBR<br>CLASSES</th>';
    titresEff.forEach(function (titre, i) {
      html += '<th colspan="3" class="cat' + (i < titresEff.length - 1 ? " sep" : "") +
              '" style="width:14.833%;">' + titre + "</th>";
    });
    html += "</tr><tr>";
    groupesEff.forEach(function (pre, i) {
      html += "<th>G</th><th>F</th>" +
        '<th' + (i < groupesEff.length - 1 ? ' class="sep"' : "") + ">T</th>";
    });
    html += "</tr>";

    (ctx.effectifs || []).forEach(function (r) {
      html += "<tr>" + ligne(r, groupesEff, true) + "</tr>";
    });
    html += '<tr class="totale">' + ligne(t, groupesEff, true) + "</tr>" +
            "</table>";

    /* ---- L. Situation des handicapés ---- */
    html +=
'<h2 class="section">L. &nbsp; SITUATION DES HANDICAPÉS</h2>' +
'<table class="grid p5-hand">' +
  "<tr>" +
    '<th rowspan="2" style="width:7%;">COURS</th>';
    categoriesHand.forEach(function (c, i) {
      html += '<th colspan="3" class="cat' +
              (i < categoriesHand.length - 1 ? " sep" : "") +
              '" style="width:11.625%;">' + c[1] + "</th>";
    });
    html += "</tr><tr>";
    categoriesHand.forEach(function (c, i) {
      html += "<th>G</th><th>F</th>" +
        '<th' + (i < categoriesHand.length - 1 ? ' class="sep"' : "") + ">T</th>";
    });
    html += "</tr>";

    (ctx.handicaps || []).forEach(function (r) {
      html += "<tr>" + ligne(r, categoriesHand.map(function (c) { return c[0]; })) +
              "</tr>";
    });
    html += '<tr class="totale">' +
            ligne(th, categoriesHand.map(function (c) { return c[0]; })) +
            "</tr></table>";

    /* ---- M. Mobiliers scolaires ---- */
    html +=
'<h2 class="section">M. &nbsp; MOBILIERS SCOLAIRES</h2>' +
'<table class="grid p5-mob">' +
  "<tr>" +
    '<th style="width:48%; text-align:left; font-style:italic;">Mobilier</th>' +
    '<th style="width:13%; font-style:italic;">Bon</th>' +
    '<th style="width:13%; font-style:italic;">A réparer</th>' +
    '<th style="width:13%; font-style:italic;">Total</th>' +
    '<th style="width:13%; font-style:italic;">Déficit</th>' +
  "</tr>";

    (ctx.mobilier || []).forEach(function (m) {
      html += "<tr>" +
        "<td>" + u(m.designation) + "</td>" +
        '<td class="n">' + p2(m.bon) + "</td>" +
        '<td class="n">' + p2(m.a_reparer) + "</td>" +
        '<td class="n">' + p2(m.total) + "</td>" +
        '<td class="n">' + p2(m.defecat) + "</td>" +
      "</tr>";
    });
    html += "</table></div>";

    return html;
  }

  /* -----------------------------------------------------------------------
     TABLEAU 5 COLONNES RÉUTILISABLE (N, O, P, Q)
     ----------------------------------------------------------------------- */
  function stuffTable(list, min, titreEntete) {
    var html =
'<table class="grid compact">' +
  '<tr>' +
    '<th style="width:38%;">' + titreEntete + '</th>' +
    '<th style="width:11%;">Quantité</th>' +
    '<th style="width:14%;">Provenance</th>' +
    '<th style="width:11%;">Besoins</th>' +
    '<th style="width:26%;">Observations</th>' +
  '</tr>';

    if (!list.length) {
      html += '<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td></tr>';
      min = min - 1;
    }
    list.forEach(function (m) {
      html += '<tr>' +
        '<td>' + u(m.titre) + '</td>' +
        '<td class="n">' + p2(m.quantite) + '</td>' +
        '<td class="c">' + u(m.provenance) + '</td>' +
        '<td class="n">' + u(m.besoins) + '</td>' +
        '<td>' + u(m.observations) + '</td>' +
      '</tr>';
    });
    html += emptyRows(list.length, min, 5);
    html += '</table>';
    return html;
  }

  /* -----------------------------------------------------------------------
     PAGE 6 : N
     ----------------------------------------------------------------------- */
  function page6(ctx) {
    return '<h2 class="section">N. &nbsp; RECENSESEMENT DES MANUELS</h2>' +
           stuffTable(ctx.manuels, 6, "Titre");
  }

  /* -----------------------------------------------------------------------
     PAGE 7 : O + P + Q + signature
     ----------------------------------------------------------------------- */
  function page7(ctx) {
    var html =
'<h2 class="section">O. &nbsp; AUTRES MANUELS DISPONIBLES A L\'ÉCOLE</h2>' +
stuffTable(ctx.autres_manuels, 6, "Titre") +
'<h2 class="section">P. &nbsp; RECENSESEMENT DU MATÉRIEL DIDACTIQUE</h2>' +
stuffTable(ctx.materiel, 14, "Désignation") +
'<h2 class="section">Q. &nbsp; AUTRES MATÉRIEL DISPONIBLE A L\'ÉCOLE</h2>' +
stuffTable(ctx.autres_materiels, 4, "Désignation") +
'<div class="signature">Le Directeur</div>' +
'<div class="pied">Généré le ' + u(ctx.meta.soumission) +
  ' — Soumission n° ' + u(ctx.meta.id) + '</div>';

    return html;
  }

  /* -----------------------------------------------------------------------
     ASSEMBLAGE
     ----------------------------------------------------------------------- */
  var TITRES_PAGES = [
    "En-tête + A + B + C + D",
    "E + F + G",
    "H + I — Double-flux et multigrades",
    "J — Personnel",
    "K + L + M — Effectifs, handicapés et mobilier",
    "N — Manuels",
    "O + P + Q + signature"
  ];

  /** Renvoie le tableau des 7 contenus de page (sans le conteneur). */
  function pageContents(ctx) {
    return [page1(ctx), page2(ctx), page3(ctx), page4(ctx),
            page5(ctx), page6(ctx), page7(ctx)];
  }

  /** Renvoie le HTML complet des 7 <div class="pdf-page">. */
  function buildPages(ctx) {
    return pageContents(ctx).map(function (content, i) {
      return '<div class="pdf-page" data-page="' + (i + 1) + '">' +
               '<div class="page-inner">' + content + '</div>' +
             '</div>';
    }).join("\n");
  }

  /** Injecte le rapport dans un conteneur et ajuste l'échelle d'affichage. */
  function renderPreview(container, ctx) {
    container.innerHTML = buildPages(ctx);
    fitPreview(container);
    return container.querySelectorAll(".pdf-page");
  }

  /** Réduit chaque page à la largeur disponible (aperçu écran). */
  function fitPreview(container) {
    var pages = container.querySelectorAll(".pdf-page");
    if (!pages.length) { return; }
    var avail = container.clientWidth ||
                (container.parentElement && container.parentElement.clientWidth) || 1040;
    var pagePx = 275 * 96 / 25.4;               /* 275 mm en pixels */
    var scale = Math.min(1, (avail - 4) / pagePx);
    var hauteurPx = 194 * 96 / 25.4;
    Array.prototype.forEach.call(pages, function (pg, i) {
      pg.style.transform = "scale(" + scale + ")";
      pg.style.transformOrigin = "top left";
      var slot = pg.parentElement;
      if (slot && slot.classList.contains("apercu-slot")) {
        slot.style.height = Math.ceil(hauteurPx * scale) + 26 + "px";
      }
      var leg = slot && slot.querySelector(".apercu-legende");
      if (leg) {
        leg.textContent = "Page " + (i + 1) + " / " + pages.length +
                          " — " + TITRES_PAGES[i];
      }
    });
    container.style.setProperty("--apercu-echelle", scale);
  }

  R.esc = esc;
  R.buildPages = buildPages;
  R.pageContents = pageContents;
  R.renderPreview = renderPreview;
  R.fitPreview = fitPreview;
  R.TITRES_PAGES = TITRES_PAGES;

}(window));
