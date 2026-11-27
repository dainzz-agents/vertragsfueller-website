// Läuft vor dem ersten Zeichnen: merkt "JavaScript ist da" und stellt die gewählte Ansicht wieder her.
(function () {
  var wurzel = document.documentElement;
  wurzel.classList.add('js');
  try {
    var thema = localStorage.getItem('vf-thema');
    if (thema === 'hell' || thema === 'dunkel') wurzel.dataset.thema = thema;
  } catch (e) { /* ohne Speicher gilt die Einstellung des Geräts */ }
})();
