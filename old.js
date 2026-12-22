// Not a module, so that browsers too old for app.js still run it and show the message.
addEventListener('load', function () {
  if (!document.getElementById('proPrice').textContent) // filled in by app.js
    document.getElementById('old').hidden = false;
});
