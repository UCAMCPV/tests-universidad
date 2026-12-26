/* Interacciones compartidas por las guías y el banco de preguntas. */
(function () {
  "use strict";
  var pokemonPath = new URL("pokemon/", document.currentScript.src).href;
  function noop() {}
  var cancelDrag = noop;

  function clearPokemon(root) {
    root.querySelectorAll(".g-pokemon-effect").forEach(function (effect) { effect.remove(); });
  }

  function pokemonHtml(name) {
    return '<img class="g-pokemon" src="' + pokemonPath + name + '.png" width="96" height="96" alt="">';
  }

  function showOutcome(card, ok, top) {
    clearPokemon(card.closest("main") || card);
    var effect = document.createElement("div"), h = "";
    effect.className = "g-pokemon-effect g-outcome " + (ok ? "g-outcome-ok" : "g-outcome-ko");
    effect.setAttribute("aria-hidden", "true");
    effect.style.top = Math.max(32, top - 48) + "px";
    if (ok) {
      h = '<div class="g-outcome-party">';
      for (var k = 0; k < 16; k++) h += '<i class="g-confetti" style="--i:' + k + '"></i>';
      h += "</div>" + pokemonHtml("pikachu") + pokemonHtml("eevee");
    } else h = pokemonHtml("gengar");
    effect.innerHTML = h;
    card.appendChild(effect);
    setTimeout(function () { effect.remove(); }, 2800);
  }

  function crossOut(card, choice, control) {
    var effect = document.createElement("span");
    effect.className = "g-pokemon-effect g-crossout";
    effect.setAttribute("aria-hidden", "true");
    effect.innerHTML = pokemonHtml("pikachu");
    var bounds = choice.getBoundingClientRect();
    if (control && (bounds.bottom < 160 || bounds.top > window.innerHeight)) {
      var field = control.getBoundingClientRect(), question = card.getBoundingClientRect();
      effect.style.inset = "auto";
      effect.style.top = (field.top - question.top) + "px";
      effect.style.left = (field.left - question.left) + "px";
      effect.style.width = field.width + "px";
      effect.style.height = field.height + "px";
      card.appendChild(effect);
    } else choice.appendChild(effect);
    setTimeout(function () { effect.remove(); }, 850);
  }

  function wireDrag(card, sourceSelector, targetSelector, readValue, drop, viewport) {
    var drag = null, frame = null, suppressClick = false;
    function stopDrag() {
      cancelAnimationFrame(frame);
      if (drag && drag.ghost) {
        drag.ghost.remove();
        drag.source.classList.remove("g-drag-origin");
      }
      card.querySelectorAll(".g-drag-over").forEach(function (el) { el.classList.remove("g-drag-over"); });
      card.classList.remove("g-diagram-dragging");
      var old = drag; drag = null;
      if (cancelDrag === stopDrag) cancelDrag = noop;
      if (old && old.source.hasPointerCapture(old.id)) old.source.releasePointerCapture(old.id);
    }
    function dragFrame() {
      if (!drag || !drag.ghost) return;
      if (drag.y < 180) window.scrollBy(0, -10);
      else if (drag.y > window.innerHeight - 48) window.scrollBy(0, 10);
      var bounds = viewport && viewport.getBoundingClientRect();
      if (bounds && drag.y >= bounds.top && drag.y <= bounds.bottom) {
        if (drag.x < bounds.left + 40) viewport.scrollLeft -= 10;
        else if (drag.x > bounds.right - 40) viewport.scrollLeft += 10;
      }
      var under = document.elementFromPoint(drag.x, drag.y);
      var target = under && under.closest(targetSelector);
      if (!target || !card.contains(target) || target.disabled) target = null;
      card.querySelectorAll(".g-drag-over").forEach(function (el) { if (el !== target) el.classList.remove("g-drag-over"); });
      if (target) target.classList.add("g-drag-over");
      frame = requestAnimationFrame(dragFrame);
    }
    card.addEventListener("pointerdown", function (event) {
      suppressClick = false;
      var source = event.target.closest(sourceSelector);
      if (!source || !card.contains(source) || source.disabled || event.button !== 0 || !event.isPrimary) return;
      var value = readValue(source);
      if (value == null || value === "") return;
      cancelDrag();
      drag = { source: source, id: event.pointerId, value: value, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, ghost: null };
      cancelDrag = stopDrag;
      source.setPointerCapture(event.pointerId);
    });
    card.addEventListener("pointermove", function (event) {
      if (!drag || event.pointerId !== drag.id) return;
      drag.x = event.clientX; drag.y = event.clientY;
      if (!drag.ghost && Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < 6) return;
      event.preventDefault();
      if (!drag.ghost) {
        drag.ghost = document.createElement("div");
        drag.ghost.className = "g-drag-ghost";
        drag.ghost.setAttribute("aria-hidden", "true");
        drag.ghost.textContent = drag.source.querySelector(".g-choice-text") ? drag.source.querySelector(".g-choice-text").textContent : drag.source.textContent;
        drag.source.classList.add("g-drag-origin");
        document.body.appendChild(drag.ghost);
        card.classList.add("g-diagram-dragging");
        frame = requestAnimationFrame(dragFrame);
      }
      var x = Math.max(8, Math.min(drag.x + 14, window.innerWidth - drag.ghost.offsetWidth - 8));
      drag.ghost.style.transform = "translate(" + x + "px," + Math.max(8, drag.y - 20) + "px)";
    });
    card.addEventListener("pointerup", function (event) {
      if (!drag || event.pointerId !== drag.id) return;
      if (drag.ghost) {
        var under = document.elementFromPoint(event.clientX, event.clientY);
        var target = under && under.closest(targetSelector), value = drag.value;
        suppressClick = true;
        stopDrag();
        if (target && card.contains(target) && !target.disabled) drop(target, value);
        return;
      }
      stopDrag();
    });
    card.addEventListener("pointercancel", stopDrag);
    card.addEventListener("lostpointercapture", stopDrag);
    card.addEventListener("click", function (event) {
      if (!suppressClick || !event.detail) return;
      suppressClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
    card.addEventListener("keydown", function (event) {
      if (event.key === "Escape") stopDrag();
    });
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { clearPokemon(document); cancelDrag(); }
  });

  window.TUQuestionControls = {
    clearPokemon: clearPokemon,
    crossOut: crossOut,
    showOutcome: showOutcome,
    wireDrag: wireDrag,
    cancelDrag: function () { cancelDrag(); }
  };
})();
