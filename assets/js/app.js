/* =====================================================================
   LocalFix - client side behaviour
   Progressive enhancement only: every action works without JavaScript.
   ===================================================================== */

(function () {
  'use strict';

  /* -- Instant Delegated Dark/Light Theme & বাংলা | EN Language Switch -- */
  var getDict = function () {
    var el = document.getElementById('lf-i18n-data');
    if (!el || !el.textContent) { return {}; }
    try { return JSON.parse(el.textContent) || {}; } catch (_e) { return {}; }
  };

  var i18nDict = null;
  var lfLang = (document.documentElement.lang === 'bn') ? 'bn' : 'en';
  var lfT = function (enKey) {
    if (!i18nDict) { i18nDict = getDict(); }
    return (lfLang === 'bn' && i18nDict[enKey]) ? i18nDict[enKey] : enKey;
  };

  var applyTheme = function (theme) {
    var next = (theme === 'dark') ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    document.documentElement.setAttribute('data-bs-theme', next);
    try { localStorage.setItem('lf_theme', next); } catch (_e) {}
    document.cookie = 'lf_theme=' + next + ';path=/;max-age=31536000;SameSite=Lax';
    document.querySelectorAll('[data-theme-icon]').forEach(function (ic) {
      ic.textContent = (next === 'dark') ? '☀️' : '🌙';
    });
  };

  var applyI18n = function (lang) {
    if (!i18nDict) { i18nDict = getDict(); }
    lfLang = (lang === 'bn') ? 'bn' : 'en';
    document.documentElement.lang = lfLang;
    try { localStorage.setItem('lf_lang', lfLang); } catch (_e) {}
    document.cookie = 'lf_lang=' + lfLang + ';path=/;max-age=31536000;SameSite=Lax';

    document.querySelectorAll('[data-lang-choice]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.dataset.langChoice === lfLang);
    });
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var key = el.dataset.i18n;
      if (key) { el.textContent = lfT(key); }
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
      var key = el.dataset.i18nPlaceholder;
      if (key) { el.setAttribute('placeholder', lfT(key)); }
    });
    document.querySelectorAll('[data-i18n-title]').forEach(function (el) {
      var key = el.dataset.i18nTitle;
      if (key) { el.setAttribute('title', lfT(key)); }
    });
    try {
      document.dispatchEvent(new CustomEvent('lf:langchange', { detail: { lang: lfLang } }));
    } catch (_e) {}
  };

  document.addEventListener('click', function (evt) {
    var themeBtn = evt.target && evt.target.closest ? evt.target.closest('[data-theme-toggle]') : null;
    if (themeBtn) {
      var currTheme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      applyTheme(currTheme === 'dark' ? 'light' : 'dark');
      return;
    }
    var langBtn = evt.target && evt.target.closest ? evt.target.closest('[data-lang-choice]') : null;
    if (langBtn) {
      applyI18n(langBtn.dataset.langChoice);
    }
  });

  var whenLeafletReady = function (fn) {
    if (window.L) { fn(); return; }
    var tries = 0;
    var timer = setInterval(function () {
      tries += 1;
      if (window.L) {
        clearInterval(timer);
        fn();
      } else if (tries >= 25) {
        clearInterval(timer);
      }
    }, 120);
  };

  var invalidateMapSoon = function (map, container) {
    if (!map) { return; }
    setTimeout(function () { try { map.invalidateSize(); } catch (_e) {} }, 60);
    setTimeout(function () { try { map.invalidateSize(); } catch (_e) {} }, 300);
    setTimeout(function () { try { map.invalidateSize(); } catch (_e) {} }, 800);
    if (container && window.ResizeObserver) {
      try {
        var ro = new ResizeObserver(function () {
          try { map.invalidateSize(); } catch (_e) {}
        });
        ro.observe(container);
      } catch (_e) {}
    }
  };

  document.addEventListener('DOMContentLoaded', function () {
    applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
    applyI18n(document.documentElement.lang === 'bn' ? 'bn' : 'en');

    /* -- Location capture for provider profile coordinates --------------- */
    document.querySelectorAll('[data-coordinate-location]').forEach(function (widget) {
      var locationButton = widget.querySelector('[data-coordinate-current-location]');
      var latitudeField = widget.querySelector('[data-coordinate-latitude]');
      var longitudeField = widget.querySelector('[data-coordinate-longitude]');
      var latitudeDisplay = widget.querySelector('[data-coordinate-latitude-display]');
      var longitudeDisplay = widget.querySelector('[data-coordinate-longitude-display]');
      var status = widget.querySelector('[data-coordinate-status]');
      var clearButton = widget.querySelector('[data-coordinate-clear]');
      if (!latitudeField || !longitudeField || !status) { return; }

      var showStatus = function (message, type) {
        status.className = type ? 'alert alert-' + type + ' py-2 mt-2 mb-0' : 'form-hint mt-2 mb-0';
        status.textContent = message;
      };
      var setCoordinates = function (latitude, longitude) {
        latitudeField.value = latitude;
        longitudeField.value = longitude;
        if (latitudeDisplay) { latitudeDisplay.value = latitude; }
        if (longitudeDisplay) { longitudeDisplay.value = longitude; }
      };

      if (locationButton) {
        var buttonLabel = locationButton.textContent.trim();
        locationButton.addEventListener('click', function () {
          if (!navigator.geolocation) {
            showStatus('This browser does not support location detection.', 'danger');
            return;
          }

          locationButton.disabled = true;
          locationButton.textContent = 'Finding location...';
          showStatus('Waiting for permission to use your current location.');
          navigator.geolocation.getCurrentPosition(function (position) {
            var latitude = position.coords.latitude.toFixed(7);
            var longitude = position.coords.longitude.toFixed(7);
            setCoordinates(latitude, longitude);
            showStatus('Location detected. Coordinates will be saved with your provider profile.', 'success');
            locationButton.disabled = false;
            locationButton.textContent = buttonLabel;
          }, function (error) {
            var message = 'Current location could not be detected.';
            if (error.code === error.PERMISSION_DENIED) {
              message = 'Location permission was denied. Allow access in your browser and try again.';
            } else if (error.code === error.POSITION_UNAVAILABLE) {
              message = 'Your current location is unavailable. Try again or enter coordinates manually.';
            } else if (error.code === error.TIMEOUT) {
              message = 'Location detection timed out. Please try again.';
            }
            showStatus(message, 'danger');
            locationButton.disabled = false;
            locationButton.textContent = buttonLabel;
          }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
        });
      }

      if (clearButton) {
        clearButton.addEventListener('click', function () {
          setCoordinates('', '');
          showStatus('Saved coordinates cleared. Save your profile to remove your nearby location.', 'success');
        });
      }
    });

    /* -- Destructive actions ask first ---------------------------------- */
    document.querySelectorAll('[data-confirm]').forEach(function (el) {
      var eventName = el.tagName === 'FORM' ? 'submit' : 'click';
      el.addEventListener(eventName, function (evt) {
        if (!window.confirm(el.dataset.confirm)) {
          evt.preventDefault();
        }
      });
    });

    /* -- Auto-dismiss flash messages ------------------------------------ */
    var flashes = document.querySelectorAll('.flash-stack .alert');
    flashes.forEach(function (el) {
      var life = parseInt(el.dataset.life || '6000', 10);
      if (el.classList.contains('alert-danger')) { return; } // errors stay
      setTimeout(function () {
        el.classList.add('flash-hide');
        setTimeout(function () { el.remove(); }, 400);
      }, life);
    });

    /* -- Star rating widget --------------------------------------------- */
    var starForm = document.querySelector('[data-star-form]');
    if (starForm) {
      var output = starForm.querySelector('[data-star-output]');
      var labels = starForm.querySelectorAll('.star-input label');
      var WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

      var sync = function () {
        var checked = starForm.querySelector('input[name="rating"]:checked');
        if (output && checked) {
          output.textContent = checked.value + ' - ' + (WORDS[checked.value] || '');
        }
      };

      labels.forEach(function (label) {
        label.addEventListener('mouseenter', function () {
          var input = starForm.querySelector('#' + label.getAttribute('for'));
          if (output && input) {
            output.textContent = input.value + ' - ' + (WORDS[input.value] || '');
          }
        });
      });

      starForm.addEventListener('mouseout', function (evt) {
        if (!starForm.contains(evt.relatedTarget)) { sync(); }
      });
      starForm.addEventListener('change', sync);
      sync();
    }

    /* -- Show / hide password ------------------------------------------- */
    document.querySelectorAll('[data-toggle-password]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var field = document.querySelector(btn.dataset.togglePassword);
        if (!field) { return; }
        var hidden = field.type === 'password';
        field.type = hidden ? 'text' : 'password';
        btn.textContent = hidden ? 'Hide' : 'Show';
        btn.setAttribute('aria-label', hidden ? 'Hide password' : 'Show password');
      });
    });

    /* -- Character counter ---------------------------------------------- */
    document.querySelectorAll('[data-counter]').forEach(function (field) {
      var selector = field.dataset.counter || '';
      if (!selector) { return; }
      var out = null;
      try {
        out = document.querySelector(selector);
      } catch (_err) {
        return;
      }
      if (!out) { return; }
      var max = field.getAttribute('maxlength');
      var update = function () {
        out.textContent = field.value.length + (max ? ' / ' + max : '');
      };
      field.addEventListener('input', update);
      update();
    });

    /* -- Password strength indicator & match hint ---------------------- */
    document.querySelectorAll('[data-password-strength]').forEach(function (field) {
      var meter = document.querySelector(field.dataset.passwordStrength);
      if (!meter) { return; }
      var segs = meter.querySelectorAll('[data-strength-seg]');
      var label = meter.querySelector('[data-strength-label]');
      var levels = [
        { cls: '', text: 'Use 8+ characters with letters & numbers' },
        { cls: 'is-weak', text: 'Weak — add more characters or numbers' },
        { cls: 'is-fair', text: 'Fair — mix uppercase, numbers or symbols' },
        { cls: 'is-good', text: 'Good — add a symbol for stronger security' },
        { cls: 'is-strong', text: 'Strong password' }
      ];
      var evaluate = function () {
        var val = field.value || '';
        if (!val) {
          segs.forEach(function (s) { s.className = 'lf-strength-seg'; });
          if (label) { label.textContent = levels[0].text; label.className = 'form-hint'; }
          return;
        }
        var score = 0;
        if (val.length >= 8) { score += 1; }
        if (val.length >= 12) { score += 1; }
        if (/[a-z]/.test(val) && /[A-Z]/.test(val)) { score += 1; }
        if (/\d/.test(val)) { score += 1; }
        if (/[^A-Za-z0-9]/.test(val)) { score += 1; }
        var level = val.length < 8 ? 1 : Math.min(4, Math.max(1, Math.ceil((score / 5) * 4)));
        var cfg = levels[level];
        segs.forEach(function (s, idx) {
          s.className = 'lf-strength-seg' + (idx < level ? ' ' + cfg.cls : '');
        });
        if (label) {
          label.textContent = cfg.text;
          label.className = 'form-hint ' + (level === 4 ? 'text-success fw-semibold' : (level === 1 ? 'text-danger' : ''));
        }
      };
      field.addEventListener('input', evaluate);
      evaluate();
    });

    document.querySelectorAll('[data-password-match]').forEach(function (confirmField) {
      var source = document.querySelector(confirmField.dataset.passwordMatch);
      var hint = document.querySelector(confirmField.dataset.matchHint || '');
      if (!source || !hint) { return; }
      var syncMatch = function () {
        if (!confirmField.value) { hint.textContent = ''; return; }
        if (confirmField.value === source.value) {
          hint.textContent = 'Passwords match';
          hint.className = 'form-hint text-success fw-semibold';
        } else {
          hint.textContent = 'Passwords do not match yet';
          hint.className = 'form-hint text-danger';
        }
      };
      confirmField.addEventListener('input', syncMatch);
      source.addEventListener('input', syncMatch);
    });

    /* -- Demo account quick-fill (login.php) --------------------------- */
    document.querySelectorAll('[data-demo-fill]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var emailInput = document.querySelector('#email');
        var passInput = document.querySelector('#password');
        if (emailInput) { emailInput.value = btn.dataset.demoEmail || ''; }
        if (passInput) { passInput.value = btn.dataset.demoPass || ''; }
        document.querySelectorAll('[data-demo-fill]').forEach(function (item) {
          item.classList.remove('is-filled');
        });
        btn.classList.add('is-filled');
        if (emailInput) { emailInput.focus(); }
      });
    });

    /* -- Booking date/time defaults (no restrictive time barriers) ------ */
    var dateField = document.querySelector('[data-booking-date]');
    var timeField = document.querySelector('[data-booking-time]');
    if (dateField && timeField) {
      var today = new Date();
      var iso = function (d) {
        return d.getFullYear() + '-' +
               String(d.getMonth() + 1).padStart(2, '0') + '-' +
               String(d.getDate()).padStart(2, '0');
      };
      if (!dateField.value) { dateField.value = iso(today); }
      if (!timeField.value) { timeField.value = '10:00'; }
    }

    /* -- Reject double submits with animated spinner -------------------- */
    document.querySelectorAll('form[data-once]').forEach(function (form) {
      var resetButton = function (btn) {
        if (!btn) { return; }
        btn.disabled = false;
        btn.classList.remove('is-loading');
        if (btn.dataset.originalHtml !== undefined) {
          btn.innerHTML = btn.dataset.originalHtml;
        }
      };
      form.addEventListener('submit', function (evt) {
        if (evt.defaultPrevented) { return; }
        var btn = form.querySelector('[type="submit"]');
        if (btn) {
          if (btn.dataset.originalHtml === undefined) {
            btn.dataset.originalHtml = btn.innerHTML;
          }
          var busyText = btn.dataset.busyText || 'Working...';
          btn.disabled = true;
          btn.classList.add('is-loading');
          btn.textContent = '';
          var spinner = document.createElement('span');
          spinner.className = 'lf-spinner';
          spinner.setAttribute('aria-hidden', 'true');
          btn.appendChild(spinner);
          btn.appendChild(document.createTextNode(busyText));
          setTimeout(function () { resetButton(btn); }, 8000);
        }
      });
      window.addEventListener('pageshow', function () {
        resetButton(form.querySelector('[type="submit"]'));
      });
    });

    /* -- Lightweight scroll-reveal micro-animations --------------------- */
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var revealEls = document.querySelectorAll('[data-reveal]');
    if (revealEls.length && !reduceMotion && 'IntersectionObserver' in window) {
      document.documentElement.classList.add('lf-reveal-ready');
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      }, { threshold: 0.1, rootMargin: '0px 0px -30px 0px' });
      revealEls.forEach(function (el) { observer.observe(el); });
    } else {
      revealEls.forEach(function (el) { el.classList.add('is-visible'); });
    }

    /* -- Filter chips: submit on change --------------------------------- */
    document.querySelectorAll('[data-auto-submit]').forEach(function (el) {
      el.addEventListener('change', function () {
        var form = el.closest('form');
        if (form) { form.submit(); }
      });
    });

    /* -- Table row click -> follow its link ----------------------------- */
    document.querySelectorAll('tr[data-href]').forEach(function (row) {
      row.style.cursor = 'pointer';
      row.addEventListener('click', function (evt) {
        if (evt.target.closest('a, button, form, input, select')) { return; }
        window.location.href = row.dataset.href;
      });
    });

    /* -- Keep the navbar from losing the page during a search ----------- */
    var searchInputs = document.querySelectorAll('[data-search-submit-on]');
    searchInputs.forEach(function (input) {
      input.addEventListener('keydown', function (evt) {
        if (evt.key === 'Enter') { input.form && input.form.submit(); }
      });
    });

    /* -- Privacy-conscious Leaflet location pickers -------------------- */
    document.querySelectorAll('[data-location-map]').forEach(function (widget) {
      var mapElement = widget.querySelector('[data-map-canvas]');
      var status = widget.querySelector('[data-map-status]');
      if (!mapElement) { return; }
      whenLeafletReady(function () {
      try {
      if (!window.L) {
        if (status) { status.textContent = 'The map library could not be loaded. You can still enter the address manually.'; }
        return;
      }

      var mode = widget.dataset.mapMode || 'booking';
      var editable = mode !== 'readonly';
      var latField = widget.querySelector('[data-map-latitude]');
      var lngField = widget.querySelector('[data-map-longitude]');
      var addressField = widget.querySelector('[data-map-address]');
      var mapAreasField = widget.querySelector('[data-map-areas]');
      var areaLabelField = widget.querySelector('[data-area-label]');
      var areaList = widget.querySelector('[data-area-list]');
      var areaPoints = [];
      var areaMarkers = [];
      var activePoint = null;
      var marker = null;
      var mapInteracted = false;
      var selectedAreaIndex = -1;

      var initialLat = parseFloat(widget.dataset.initialLat);
      var initialLng = parseFloat(widget.dataset.initialLng);
      if (!Number.isFinite(initialLat) || !Number.isFinite(initialLng)) {
        initialLat = 23.8103;
        initialLng = 90.4125;
      }

      var map = L.map(mapElement, { scrollWheelZoom: false }).setView([initialLat, initialLng], 13);
      invalidateMapSoon(map, mapElement);
      var tileErrors = 0;
      var tileLayer = L.tileLayer(widget.dataset.tileUrl || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
      });

      var setStatus = function (message, isError) {
        if (!status) { return; }
        status.textContent = message;
        status.classList.toggle('text-danger', !!isError);
        status.classList.toggle('text-muted-2', !isError);
      };

      var makeMarkerIcon = function (variant) {
        return L.divIcon({
          className: 'lf-leaflet-icon',
          html: '<span class="lf-map-marker lf-map-marker-' + variant + '"></span>',
          iconSize: [24, 24],
          iconAnchor: [12, 12],
          popupAnchor: [0, -12]
        });
      };

      setStatus('Loading OpenStreetMap tiles...');
      tileLayer.on('tileerror', function () {
        tileErrors += 1;
        setStatus('Map tiles could not be loaded. Check your connection; you can still manage saved area pins.', true);
      });
      tileLayer.on('load', function () {
        if (tileErrors > 0) { return; }
        if (mapInteracted) { return; }
        setStatus(mode === 'areas' && areaPoints.length === 0
          ? 'Map ready. Click the map or search a neighbourhood to choose a service area.'
          : 'OpenStreetMap tiles loaded.');
      });
      tileLayer.addTo(map);

      var saveCoords = function (point) {
        activePoint = point ? { latitude: point.lat, longitude: point.lng } : null;
        if (latField) { latField.value = point ? point.lat.toFixed(7) : ''; }
        if (lngField) { lngField.value = point ? point.lng.toFixed(7) : ''; }
      };

      var placeMarker = function (latitude, longitude, label, variant) {
        var point = L.latLng(latitude, longitude);
        variant = variant || (mode === 'nearby' ? 'customer' : 'draft');
        map.setView(point, Math.max(map.getZoom(), 15));
        if (!marker) {
          marker = L.marker(point, { draggable: editable, icon: makeMarkerIcon(variant) }).addTo(map);
          marker.on('dragend', function () {
            saveCoords(marker.getLatLng());
            setStatus('Marker moved. Coordinates are ready to save.');
          });
        } else {
          marker.setLatLng(point);
          marker.setIcon(makeMarkerIcon(variant));
        }
        if (label) {
          var popup = document.createElement('span');
          popup.textContent = label;
          marker.bindPopup(popup);
        }
        saveCoords(point);
        setStatus('Selected location: ' + point.lat.toFixed(6) + ', ' + point.lng.toFixed(6));
        return point;
      };

      var renderAreas = function () {
        if (areaList) {
          areaList.replaceChildren();
          areaPoints.forEach(function (area, index) {
            var item = document.createElement('span');
            item.className = 'badge bg-light text-dark border d-inline-flex align-items-center gap-2';
            var name = document.createElement('span');
            name.textContent = area.name;
            var remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'btn-close';
            remove.setAttribute('aria-label', 'Remove ' + area.name);
            remove.dataset.removeArea = String(index);
            item.append(name, remove);
            areaList.appendChild(item);
          });
        }
        if (mapAreasField) { mapAreasField.value = JSON.stringify(areaPoints); }
      };

      var createAreaMarker = function (area) {
        var areaMarker = L.marker([Number(area.latitude), Number(area.longitude)], {
          draggable: editable,
          icon: makeMarkerIcon('area')
        }).addTo(map);
        areaMarker.bindPopup(area.name);
        areaMarker.on('dragend', function () {
          var point = areaMarker.getLatLng();
          area.latitude = Number(point.lat.toFixed(7));
          area.longitude = Number(point.lng.toFixed(7));
          selectedAreaIndex = areaPoints.indexOf(area);
          saveCoords(point);
          mapInteracted = true;
          renderAreas();
          setStatus('Moved ' + area.name + '. Save the profile to apply the updated location.');
        });
        areaMarker.on('click', function () {
          mapInteracted = true;
          selectedAreaIndex = areaPoints.indexOf(area);
          saveCoords(areaMarker.getLatLng());
          if (areaLabelField) { areaLabelField.value = area.name; }
          setStatus('Selected ' + area.name + '. Edit its name and choose Add pinned area to update it, or Remove to delete it.');
        });
        areaMarkers.push(areaMarker);
        return areaMarker;
      };

      if (mode === 'areas' && mapAreasField && mapAreasField.value) {
        try {
          var parsed = JSON.parse(mapAreasField.value);
          if (Array.isArray(parsed)) {
            areaPoints = parsed.filter(function (area) {
              return area && typeof area.name === 'string'
                && Number.isFinite(Number(area.latitude)) && Number.isFinite(Number(area.longitude));
            }).slice(0, 20);
            areaPoints.forEach(function (area) {
              createAreaMarker(area);
            });
            renderAreas();
            if (areaMarkers.length === 1) {
              map.setView(areaMarkers[0].getLatLng(), Math.max(map.getZoom(), 15));
            } else if (areaMarkers.length > 1) {
              map.fitBounds(L.latLngBounds(areaMarkers.map(function (areaMarker) {
                return areaMarker.getLatLng();
              })).pad(0.15));
            }
          }
        } catch (_error) {
          setStatus('Saved service areas could not be loaded. Please review them before saving.', true);
        }
      }

      if (editable) {
        map.on('click', function (event) {
          mapInteracted = true;
          selectedAreaIndex = -1;
          placeMarker(event.latlng.lat, event.latlng.lng, '', mode === 'nearby' ? 'customer' : 'draft');
          setStatus('Marker selected. You can drag it to fine-tune the location.');
        });
        if (latField && lngField && latField.value !== '' && lngField.value !== '') {
          placeMarker(Number(latField.value), Number(lngField.value));
        }
      } else {
        var readonlyLabel = widget.dataset.mapLabel || 'Selected location';
        var readonlyPopup = document.createElement('span');
        readonlyPopup.textContent = readonlyLabel;
        marker = L.marker([initialLat, initialLng]).addTo(map).bindPopup(readonlyPopup);
      }

      var providerMarkersById = {};
      var selectedProviderId = null;
      var selectProvider = function (providerId, openPopup) {
        var entry = providerMarkersById[String(providerId)];
        if (!entry) { return; }
        if (selectedProviderId !== null && providerMarkersById[String(selectedProviderId)]) {
          providerMarkersById[String(selectedProviderId)].marker.setIcon(makeMarkerIcon('provider'));
          providerMarkersById[String(selectedProviderId)].card.classList.remove('map-provider-selected');
        }
        selectedProviderId = String(providerId);
        entry.marker.setIcon(makeMarkerIcon('selected'));
        entry.card.classList.add('map-provider-selected');
        if (openPopup) {
          map.setView(entry.marker.getLatLng(), Math.max(map.getZoom(), 14));
          entry.marker.openPopup();
        }
      };

      if (mode === 'nearby') {
        try {
          var providerData = JSON.parse(widget.dataset.providerMarkers || '[]');
          if (!Array.isArray(providerData)) { throw new Error('Provider map data is invalid.'); }
          providerData.forEach(function (provider) {
            if (!provider || !Number.isInteger(Number(provider.provider_id))
              || !Number.isFinite(Number(provider.latitude)) || !Number.isFinite(Number(provider.longitude))) {
              return;
            }
            var providerId = String(provider.provider_id);
            var card = document.querySelector('[data-provider-card="' + providerId + '"]');
            if (!card) { return; }
            var popup = document.createElement('div');
            var name = document.createElement('strong');
            name.textContent = provider.name || 'Verified provider';
            var service = document.createElement('div');
            service.textContent = provider.service_name || 'Available LocalFix services';
            var distance = document.createElement('div');
            distance.textContent = Number(provider.distance_km).toFixed(1) + ' km away';
            var areaName = document.createElement('div');
            areaName.textContent = 'Service area: ' + provider.area_name;
            var profileLink = document.createElement('a');
            profileLink.href = provider.profile_url;
            profileLink.textContent = 'View provider';
            popup.append(name, service, distance, areaName, profileLink);

            var providerMarker = L.marker([Number(provider.latitude), Number(provider.longitude)], {
              icon: makeMarkerIcon('provider')
            }).addTo(map).bindPopup(popup);
            providerMarkersById[providerId] = { marker: providerMarker, card: card };
            providerMarker.on('click', function () {
              selectProvider(providerId, false);
            });
            card.addEventListener('click', function (event) {
              if (event.target.closest('a, button, form, input, select')) { return; }
              selectProvider(providerId, true);
            });
            card.addEventListener('keydown', function (event) {
              if ((event.key === 'Enter' || event.key === ' ') && !event.target.closest('a, button')) {
                event.preventDefault();
                selectProvider(providerId, true);
              }
            });
          });
        } catch (_error) {
          setStatus('Nearby provider markers could not be loaded. The provider list is still available.', true);
        }
      }

      if (mode === 'nearby' && widget.dataset.hasSearchPoint === 'true') {
        marker = L.marker([initialLat, initialLng], {
          draggable: true,
          icon: makeMarkerIcon('customer')
        }).addTo(map);
        marker.on('dragend', function () {
          saveCoords(marker.getLatLng());
          mapInteracted = true;
          setStatus('Search location moved. Submit Find nearby providers to update results.');
        });
      }
      if (mode === 'nearby') {
        var nearbyPoints = Object.keys(providerMarkersById).map(function (providerId) {
          return providerMarkersById[providerId].marker.getLatLng();
        });
        if (marker && widget.dataset.hasSearchPoint === 'true') {
          nearbyPoints.push(marker.getLatLng());
        }
        if (nearbyPoints.length > 1) {
          map.fitBounds(L.latLngBounds(nearbyPoints).pad(0.18), { maxZoom: 13 });
        }
      }

      var searchForm = widget.querySelector('[data-location-search]');
      var searchResults = widget.querySelector('[data-location-results]');
      if (searchForm) {
        var buildLocationRequest = function () {
          var body = new URLSearchParams();
          searchForm.querySelectorAll('[name]').forEach(function (field) {
            body.set(field.name, field.value);
          });
          return body;
        };
        var searchAddress = function (event) {
          if (event) { event.preventDefault(); }
          var queryField = searchForm.querySelector('[name="query"]');
          var query = queryField ? queryField.value.trim() : '';
          if (!query) {
            setStatus('Enter an address to search.', true);
            return;
          }
          setStatus('Searching OpenStreetMap…');
          if (searchResults) { searchResults.replaceChildren(); }

          var body = buildLocationRequest();
          body.set('mode', 'search');
          fetch(searchForm.dataset.endpoint, { method: 'POST', body: body, credentials: 'same-origin' })
            .then(function (response) {
              return response.json().then(function (payload) {
                if (!response.ok) { throw new Error(payload.error || 'Address search failed.'); }
                return payload;
              });
            })
            .then(function (payload) {
              var results = Array.isArray(payload.results) ? payload.results : [];
              if (!results.length) {
                setStatus('No matching address found. Try adding the area or city.', true);
                return;
              }
              var choose = function (result) {
                mapInteracted = true;
                selectedAreaIndex = -1;
                placeMarker(Number(result.latitude), Number(result.longitude), result.display_name,
                  mode === 'nearby' ? 'customer' : 'draft');
                if (addressField && mode === 'booking') { addressField.value = result.display_name; }
                if (areaLabelField && mode === 'areas' && !areaLabelField.value) {
                  areaLabelField.value = result.display_name.split(',')[0];
                }
                if (searchResults) { searchResults.replaceChildren(); }
              };
              if (results.length === 1) {
                choose(results[0]);
              } else if (searchResults) {
                results.forEach(function (result) {
                  var button = document.createElement('button');
                  button.type = 'button';
                  button.className = 'btn btn-sm btn-outline-secondary text-start';
                  button.textContent = result.display_name;
                  button.addEventListener('click', function () { choose(result); });
                  searchResults.appendChild(button);
                });
                setStatus('Choose the matching address from the results.');
              }
            })
            .catch(function (error) { setStatus(error.message, true); });
        };
        searchForm.addEventListener('submit', searchAddress);
        var searchButton = searchForm.querySelector('[data-search-location]');
        if (searchButton) { searchButton.addEventListener('click', searchAddress); }
      }

      var locateButton = widget.querySelector('[data-current-location]');
      if (locateButton) {
        locateButton.addEventListener('click', function () {
          if (!navigator.geolocation) {
            setStatus('This browser does not support location detection.', true);
            return;
          }
          setStatus('Waiting for your permission to use your current location…');
          navigator.geolocation.getCurrentPosition(function (position) {
            mapInteracted = true;
            selectedAreaIndex = -1;
            placeMarker(position.coords.latitude, position.coords.longitude, 'Current location',
              mode === 'nearby' ? 'current' : 'draft');
          }, function () {
            setStatus('Current location was unavailable or permission was denied.', true);
          }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
        });
      }

      var reverseButton = widget.querySelector('[data-reverse-address]');
      if (reverseButton) {
        reverseButton.addEventListener('click', function () {
          if (!activePoint) {
            setStatus('Choose a marker before looking up its address.', true);
            return;
          }
          var form = widget.querySelector('[data-location-search]');
          var body = new URLSearchParams();
          form.querySelectorAll('[name]').forEach(function (field) {
            body.set(field.name, field.value);
          });
          body.set('mode', 'reverse');
          body.set('latitude', activePoint.latitude);
          body.set('longitude', activePoint.longitude);
          setStatus('Looking up the selected address…');
          fetch(form.dataset.endpoint, { method: 'POST', body: body, credentials: 'same-origin' })
            .then(function (response) {
              return response.json().then(function (payload) {
                if (!response.ok) { throw new Error(payload.error || 'Address lookup failed.'); }
                return payload;
              });
            })
            .then(function (payload) {
              var result = payload.results && payload.results[0];
              if (!result) { throw new Error('No address was found for this location.'); }
              if (addressField) { addressField.value = result.display_name; }
              setStatus('Address updated from the selected marker.');
            })
            .catch(function (error) { setStatus(error.message, true); });
        });
      }

      var addAreaButton = widget.querySelector('[data-add-area]');
      if (addAreaButton) {
        addAreaButton.addEventListener('click', function () {
          var name = areaLabelField ? areaLabelField.value.trim() : '';
          if (!activePoint || !name) {
            setStatus('Choose a map point and enter its service-area name first.', true);
            return;
          }
          var normalizedName = name.replace(/\s+/g, ' ').toLowerCase();
          if (areaPoints.some(function (area, index) {
            return index !== selectedAreaIndex
              && area.name.replace(/\s+/g, ' ').toLowerCase() === normalizedName;
          })) {
            setStatus('That service-area name is already pinned. Select its existing marker to edit it.', true);
            return;
          }
          var latitude = Number(activePoint.latitude.toFixed(7));
          var longitude = Number(activePoint.longitude.toFixed(7));
          if (areaPoints.some(function (area, index) {
            return index !== selectedAreaIndex
              && Number(area.latitude).toFixed(7) === latitude.toFixed(7)
              && Number(area.longitude).toFixed(7) === longitude.toFixed(7);
          })) {
            setStatus('That map location is already pinned. Select its existing marker to edit it.', true);
            return;
          }
          if (selectedAreaIndex >= 0 && areaPoints[selectedAreaIndex]) {
            var selectedArea = areaPoints[selectedAreaIndex];
            selectedArea.name = name.replace(/\s+/g, ' ').slice(0, 120);
            selectedArea.latitude = latitude;
            selectedArea.longitude = longitude;
            if (areaMarkers[selectedAreaIndex]) {
              areaMarkers[selectedAreaIndex].setLatLng([latitude, longitude]);
              areaMarkers[selectedAreaIndex].setPopupContent(selectedArea.name);
            }
            selectedAreaIndex = -1;
            if (marker) {
              map.removeLayer(marker);
              marker = null;
            }
            saveCoords(null);
            mapInteracted = true;
            renderAreas();
            if (areaLabelField) { areaLabelField.value = ''; }
            setStatus('Service area updated. Save the profile to apply your changes.');
            return;
          }
          if (areaPoints.some(function (area) {
            return area.name.replace(/\s+/g, ' ').toLowerCase() === normalizedName;
          })) {
            setStatus('That service-area name is already pinned. Drag its existing marker to move it or remove it first.', true);
            return;
          }
          if (areaPoints.length >= 20) {
            setStatus('A provider can save up to 20 service areas.', true);
            return;
          }
          var area = {
            name: name.replace(/\s+/g, ' ').slice(0, 120),
            latitude: latitude,
            longitude: longitude
          };
          areaPoints.push(area);
          if (marker) {
            map.removeLayer(marker);
            marker = null;
          }
          saveCoords(null);
          createAreaMarker(area);
          selectedAreaIndex = -1;
          mapInteracted = true;
          renderAreas();
          if (areaLabelField) { areaLabelField.value = ''; }
          setStatus('Service area added. Save the profile to apply your changes.');
        });
      }

      if (areaList) {
        areaList.addEventListener('click', function (event) {
          var button = event.target.closest('[data-remove-area]');
          if (!button) { return; }
          var index = Number(button.dataset.removeArea);
          if (!Number.isInteger(index) || index < 0 || index >= areaPoints.length) { return; }
          areaPoints.splice(index, 1);
          if (areaMarkers[index]) {
            map.removeLayer(areaMarkers[index]);
            areaMarkers.splice(index, 1);
          }
          if (selectedAreaIndex === index) {
            selectedAreaIndex = -1;
            saveCoords(null);
            if (areaLabelField) { areaLabelField.value = ''; }
          } else if (selectedAreaIndex > index) {
            selectedAreaIndex -= 1;
          }
          mapInteracted = true;
          renderAreas();
          setStatus('Service area removed. Save the profile to apply your changes.');
        });
      }

      setTimeout(function () { map.invalidateSize(); }, 0);
      var collapseEl = widget.closest('.collapse');
      if (collapseEl) {
        collapseEl.addEventListener('shown.bs.collapse', function () {
          map.invalidateSize();
        });
      }
      } catch (err) { console.error('[LocalFix] location map error:', err); }
      });
    });

    /* -- Favorite provider quick toggle --------------------------------- */
    var showToast = function (message, type) {
      if (!message) { return; }
      var stack = document.querySelector('.flash-stack');
      if (!stack) {
        stack = document.createElement('div');
        stack.className = 'flash-stack';
        stack.setAttribute('aria-live', 'polite');
        document.body.appendChild(stack);
      }
      var alertEl = document.createElement('div');
      alertEl.className = 'alert alert-' + (type || 'success') + ' alert-dismissible fade show shadow-sm mb-2';
      alertEl.setAttribute('role', 'status');
      alertEl.textContent = message;
      stack.appendChild(alertEl);
      setTimeout(function () {
        alertEl.classList.add('flash-hide');
        setTimeout(function () { alertEl.remove(); }, 350);
      }, 3200);
    };

    document.querySelectorAll('form[data-favorite-form]').forEach(function (form) {
      form.addEventListener('submit', function (evt) {
        if (!window.fetch || !window.FormData) { return; }
        evt.preventDefault();
        var btn = form.querySelector('button[type="submit"], button:not([type])');
        if (btn && btn.disabled) { return; }
        if (btn) { btn.disabled = true; }

        fetch(form.action, {
          method: 'POST',
          body: new FormData(form),
          headers: { 'X-Requested-With': 'fetch' },
          credentials: 'same-origin'
        }).then(function (resp) {
          return resp.text().then(function (text) {
            try { return JSON.parse(text); } catch (e) { return null; }
          });
        }).then(function (data) {
          if (!data || typeof data.ok !== 'boolean') {
            form.submit();
            return;
          }
          if (!data.ok) {
            showToast(data.message || 'Could not update saved providers.', 'warning');
            return;
          }
          var selector = '[data-favorite-btn="' + String(data.provider_id) + '"]';
          document.querySelectorAll(selector).forEach(function (targetBtn) {
            targetBtn.classList.toggle('is-saved', !!data.saved);
            targetBtn.setAttribute('aria-pressed', data.saved ? 'true' : 'false');
            var iconEl = targetBtn.querySelector('[data-fav-icon]');
            if (iconEl) { iconEl.textContent = data.saved ? '♥' : '♡'; }
            var labelEl = targetBtn.querySelector('[data-fav-label]');
            if (labelEl) {
              labelEl.textContent = data.saved
                ? (targetBtn.dataset.savedLabel || 'Saved')
                : (targetBtn.dataset.unsavedLabel || 'Save');
            }
          });
          showToast(data.message, 'success');
        }).catch(function () {
          form.submit();
        }).finally(function () {
          if (btn) { btn.disabled = false; }
        });
      });
    });

    /* -- Lazy notification bell dropdown -------------------------------- */
    document.querySelectorAll('[data-notif-dropdown]').forEach(function (dropdownEl) {
      var listEl = dropdownEl.querySelector('[data-notif-list]');
      var headingEl = dropdownEl.querySelector('[data-notif-heading]');
      var feedUrl = dropdownEl.dataset.feedUrl || '';
      var actionUrl = dropdownEl.dataset.actionUrl || 'notifications.php';
      if (!listEl || !feedUrl || !window.fetch) { return; }

      var loaded = false;
      var loading = false;

      var renderEmpty = function (msg) {
        listEl.textContent = '';
        var box = document.createElement('div');
        box.className = 'px-3 py-4 text-center small text-muted-2';
        box.textContent = msg;
        listEl.appendChild(box);
      };

      var renderItems = function (data) {
        if (!data || !data.ok) {
          renderEmpty('Open notifications page to view updates.');
          return;
        }
        if (headingEl) {
          headingEl.textContent = data.unread > 0
            ? 'Notifications (' + data.unread + ' unread)'
            : 'Notifications';
        }
        var badge = dropdownEl.querySelector('[data-notif-badge]');
        if (badge) {
          if (data.unread > 0) {
            badge.textContent = data.unread > 99 ? '99+' : String(data.unread);
          } else {
            badge.remove();
          }
        }
        if (!Array.isArray(data.items) || !data.items.length) {
          renderEmpty('You have no notifications yet.');
          return;
        }

        listEl.textContent = '';
        data.items.forEach(function (item) {
          var form = document.createElement('form');
          form.method = 'post';
          form.action = actionUrl;
          form.className = 'm-0';

          var addHidden = function (name, value) {
            var input = document.createElement('input');
            input.type = 'hidden';
            input.name = name;
            input.value = value;
            form.appendChild(input);
          };
          addHidden('csrf_token', data.csrf_token || '');
          addHidden('id', String(item.id));
          addHidden('action', 'read_one');

          var btn = document.createElement('button');
          btn.type = 'submit';
          btn.className = 'w-100 text-start border-0 bg-transparent lf-notif-item' + (!item.is_read ? ' is-unread' : '');

          var row = document.createElement('div');
          row.className = 'd-flex gap-2 align-items-start';

          var icon = document.createElement('span');
          icon.setAttribute('aria-hidden', 'true');
          icon.textContent = item.icon || '🔔';

          var body = document.createElement('div');
          body.className = 'flex-grow-1 min-w-0';

          var top = document.createElement('div');
          top.className = 'd-flex justify-content-between align-items-baseline gap-2';

          var title = document.createElement('span');
          title.className = 'small fw-semibold text-truncate';
          title.textContent = item.title || 'Update';

          var ago = document.createElement('span');
          ago.className = 'small text-muted-2 text-nowrap';
          ago.style.fontSize = '.72rem';
          ago.textContent = item.ago || '';

          top.appendChild(title);
          top.appendChild(ago);
          body.appendChild(top);

          if (item.message) {
            var msg = document.createElement('div');
            msg.className = 'small text-muted-2 text-truncate';
            msg.textContent = item.message;
            body.appendChild(msg);
          }

          row.appendChild(icon);
          row.appendChild(body);
          btn.appendChild(row);
          form.appendChild(btn);
          listEl.appendChild(form);
        });
      };

      dropdownEl.addEventListener('show.bs.dropdown', function () {
        if (loaded || loading) { return; }
        loading = true;
        fetch(feedUrl, { credentials: 'same-origin' })
          .then(function (resp) { return resp.ok ? resp.json() : null; })
          .then(function (data) {
            loaded = !!data && !!data.ok;
            renderItems(data);
          })
          .catch(function () {
            renderEmpty('Open notifications page to view updates.');
          })
          .finally(function () { loading = false; });
      });
    });

    /* -- Pathao-Style Live Map Finder ([data-live-finder]) -------------- */
    document.querySelectorAll('[data-live-finder]').forEach(function (widget) {
      var mapBox = widget.querySelector('[data-live-map-canvas]');
      if (!mapBox) { return; }
      whenLeafletReady(function () {
      try {
      var resultsEl = widget.querySelector('[data-live-results]');
      var statusEl = widget.querySelector('[data-live-status]');
      var locateBtn = widget.querySelector('[data-live-locate]');
      var serviceSelect = widget.querySelector('[data-live-service]');
      var radiusSelect = widget.querySelector('[data-live-radius]');
      var endpoint = widget.dataset.endpoint || 'nearby_providers.php';
      if (!window.L) { return; }

      var initLat = parseFloat(widget.dataset.initialLat) || 23.8103;
      var initLng = parseFloat(widget.dataset.initialLng) || 90.4125;
      var map = L.map(mapBox, { scrollWheelZoom: false }).setView([initLat, initLng], 13);
      invalidateMapSoon(map, mapBox);
      L.tileLayer(widget.dataset.tileUrl || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap'
      }).addTo(map);

      var makePin = function (variant) {
        return L.divIcon({
          className: 'lf-leaflet-icon',
          html: '<span class="lf-map-marker lf-map-marker-' + variant + '"></span>',
          iconSize: [24, 24],
          iconAnchor: [12, 12],
          popupAnchor: [0, -12]
        });
      };

      var userMarker = L.marker([initLat, initLng], { draggable: true, icon: makePin('customer') }).addTo(map);
      var proLayer = L.layerGroup().addTo(map);
      var lastProviders = [];

      var setLiveStatus = function (msg) {
        if (statusEl) { statusEl.textContent = msg; }
      };

      var renderResults = function (providers) {
        lastProviders = providers || [];
        proLayer.clearLayers();
        if (resultsEl) { resultsEl.textContent = ''; }

        if (!providers || !providers.length) {
          setLiveStatus(lfLang === 'bn' ? 'এই এলাকার কাছাকাছি কোনো প্রোভাইডার পাওয়া যায়নি।' : 'No verified pros found within this radius. Try increasing radius or picking another area.');
          if (resultsEl) {
            var empty = document.createElement('div');
            empty.className = 'small text-muted-2 py-2';
            empty.textContent = lfLang === 'bn' ? 'ম্যাপে অন্য এলাকা বেছে নিন বা রেডিয়াস বাড়ান।' : 'Try selecting another Dhaka area or increasing distance.';
            resultsEl.appendChild(empty);
          }
          return;
        }

        setLiveStatus(providers.length + (lfLang === 'bn' ? ' জন প্রোভাইডার কাছাকাছি পাওয়া গেছে' : ' nearby verified pros found'));
        var bounds = L.latLngBounds([userMarker.getLatLng()]);

        providers.forEach(function (pro) {
          var pin = L.marker([pro.latitude, pro.longitude], {
            icon: makePin(pro.is_online ? 'online' : 'provider')
          });

          var popup = document.createElement('div');
          popup.style.minWidth = '175px';
          var title = document.createElement('div');
          title.className = 'fw-bold small mb-1';
          title.textContent = pro.name + (pro.is_online ? ' (' + lfT('Online') + ')' : '');
          var meta = document.createElement('div');
          meta.className = 'small text-muted mb-1';
          meta.textContent = pro.distance_km.toFixed(1) + ' ' + lfT('km away') + ' · ★ ' + (pro.review_count > 0 ? pro.rating.toFixed(1) : 'New');
          var rate = document.createElement('div');
          rate.className = 'small fw-semibold mb-2';
          rate.textContent = (pro.service_name ? pro.service_name + ': ' : '') + pro.price_label;
          var cta = document.createElement('a');
          cta.href = pro.book_url;
          cta.className = 'btn btn-primary btn-sm w-100';
          cta.textContent = lfT('Select & Request');
          popup.append(title, meta, rate, cta);
          pin.bindPopup(popup);
          pin.addTo(proLayer);
          bounds.extend([pro.latitude, pro.longitude]);

          if (resultsEl) {
            var card = document.createElement('div');
            card.className = 'border rounded-3 p-2 px-3 d-flex justify-content-between align-items-center gap-2';

            var left = document.createElement('div');
            left.className = 'min-w-0';
            var nameRow = document.createElement('div');
            nameRow.className = 'small fw-semibold text-truncate';
            nameRow.textContent = pro.name + ' ';
            if (pro.is_online) {
              var onBadge = document.createElement('span');
              onBadge.className = 'badge bg-success-subtle text-success-emphasis ms-1';
              onBadge.textContent = lfT('Online');
              nameRow.appendChild(onBadge);
            }
            var infoRow = document.createElement('div');
            infoRow.className = 'small text-muted-2 text-truncate';
            infoRow.textContent = '📍 ' + pro.area + ' · ' + pro.distance_km.toFixed(1) + ' km · ★ ' + (pro.review_count > 0 ? pro.rating.toFixed(1) : 'New') + ' · ' + pro.price_label;
            left.append(nameRow, infoRow);

            var btn = document.createElement('a');
            btn.href = pro.book_url;
            btn.className = 'btn btn-sm btn-primary text-nowrap';
            btn.textContent = lfT('Select & Request');
            card.append(left, btn);
            resultsEl.appendChild(card);
          }
        });

        map.fitBounds(bounds.pad(0.18), { maxZoom: 14 });
        setTimeout(function () { try { map.invalidateSize(); } catch (_e) {} }, 120);
      };

      var fetchNearby = function (lat, lng) {
        var r = radiusSelect ? radiusSelect.value : '15';
        var sid = serviceSelect ? serviceSelect.value : (widget.dataset.serviceId || '0');
        var url = endpoint + '?lat=' + encodeURIComponent(lat.toFixed(6)) + '&lng=' + encodeURIComponent(lng.toFixed(6)) + '&radius=' + encodeURIComponent(r) + '&service_id=' + encodeURIComponent(sid);
        setLiveStatus(lfLang === 'bn' ? 'কাছাকাছি প্রোভাইডার খোঁজা হচ্ছে...' : 'Finding nearby pros...');
        fetch(url, { credentials: 'same-origin' })
          .then(function (resp) { return resp.ok ? resp.json() : null; })
          .then(function (data) {
            if (!data || !data.ok) {
              setLiveStatus('Could not load nearby pros.');
              return;
            }
            renderResults(data.providers || []);
          })
          .catch(function () {
            setLiveStatus('Could not reach nearby search.');
          });
      };

      userMarker.on('dragend', function () {
        var pos = userMarker.getLatLng();
        fetchNearby(pos.lat, pos.lng);
      });
      map.on('click', function (ev) {
        userMarker.setLatLng(ev.latlng);
        fetchNearby(ev.latlng.lat, ev.latlng.lng);
      });

      if (locateBtn) {
        locateBtn.addEventListener('click', function () {
          if (!navigator.geolocation) {
            setLiveStatus('Geolocation is not supported in this browser.');
            return;
          }
          locateBtn.disabled = true;
          setLiveStatus(lfT('Detecting your location...'));
          navigator.geolocation.getCurrentPosition(function (pos) {
            locateBtn.disabled = false;
            var ll = L.latLng(pos.coords.latitude, pos.coords.longitude);
            userMarker.setLatLng(ll);
            map.setView(ll, 14);
            fetchNearby(ll.lat, ll.lng);
          }, function () {
            locateBtn.disabled = false;
            setLiveStatus('Permission denied or unavailable. Tap a Dhaka area or click the map.');
          }, { enableHighAccuracy: true, timeout: 9000, maximumAge: 60000 });
        });
      }

      widget.querySelectorAll('[data-quick-area]').forEach(function (chip) {
        chip.addEventListener('click', function () {
          var lat = parseFloat(chip.dataset.lat);
          var lng = parseFloat(chip.dataset.lng);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) { return; }
          var ll = L.latLng(lat, lng);
          userMarker.setLatLng(ll);
          map.setView(ll, 13);
          fetchNearby(lat, lng);
        });
      });

      if (serviceSelect) {
        serviceSelect.addEventListener('change', function () {
          var pos = userMarker.getLatLng();
          fetchNearby(pos.lat, pos.lng);
        });
      }
      if (radiusSelect) {
        radiusSelect.addEventListener('change', function () {
          var pos = userMarker.getLatLng();
          fetchNearby(pos.lat, pos.lng);
        });
      }

      document.addEventListener('lf:langchange', function () {
        if (lastProviders.length) { renderResults(lastProviders); }
      });

      var collapseParent = widget.closest('.collapse');
      if (collapseParent) {
        collapseParent.addEventListener('shown.bs.collapse', function () {
          map.invalidateSize();
          if (!lastProviders.length) {
            var pos = userMarker.getLatLng();
            fetchNearby(pos.lat, pos.lng);
          }
        });
      }
      if (widget.dataset.autoload === 'true') {
        fetchNearby(initLat, initLng);
      }
      } catch (err) { console.error('[LocalFix] live finder error:', err); }
      });
    });

    /* -- Provider Live Online & Location Toggle ------------------------- */
    document.querySelectorAll('[data-provider-online-widget]').forEach(function (widget) {
      var toggle = widget.querySelector('[data-online-toggle]');
      var shareBtn = widget.querySelector('[data-share-live-loc]');
      var heroBtn = widget.querySelector('[data-online-hero-btn]');
      var heroTitle = widget.querySelector('[data-online-hero-title]');
      var pill = widget.querySelector('[data-online-pill]');
      var pillText = widget.querySelector('[data-online-pill-text]');
      var hint = widget.querySelector('[data-online-hint]');
      var form = widget.querySelector('form[data-online-form]');
      var csrfInput = form ? form.querySelector('input[name="csrf_token"]') : null;
      var endpoint = widget.dataset.endpoint || 'live_status.php';
      if (!toggle || !form) { return; }

      var applyOnlineVisuals = function (isOnline) {
        widget.classList.toggle('is-online', !!isOnline);
        widget.classList.toggle('is-offline', !isOnline);
        if (pill) {
          pill.classList.toggle('is-online', !!isOnline);
          pill.classList.toggle('is-offline', !isOnline);
        }
        if (pillText) {
          var pKey = isOnline ? 'Online' : 'Offline';
          pillText.dataset.i18n = pKey;
          pillText.textContent = lfT(pKey);
        }
        if (heroTitle) {
          var hKey = isOnline ? 'You are Online — Receiving jobs' : 'You are Offline — Tap to go Online';
          heroTitle.dataset.i18n = hKey;
          heroTitle.textContent = lfT(hKey);
        }
        if (heroBtn) {
          var btnLabel = heroBtn.querySelector('[data-i18n]') || heroBtn;
          var bKey = isOnline ? 'Go Offline' : 'Turn On Online & GPS';
          btnLabel.dataset.i18n = bKey;
          btnLabel.textContent = lfT(bKey);
        }
      };

      var sendState = function (isOnline, lat, lng) {
        var fd = new FormData();
        fd.append('csrf_token', csrfInput ? csrfInput.value : '');
        fd.append('is_online', isOnline ? '1' : '0');
        if (lat !== null && lng !== null) {
          fd.append('latitude', String(lat.toFixed(7)));
          fd.append('longitude', String(lng.toFixed(7)));
        }
        if (hint) { hint.textContent = lfT('Updating...'); }
        if (heroBtn) { heroBtn.disabled = true; }
        fetch(endpoint, {
          method: 'POST',
          body: fd,
          headers: { 'X-Requested-With': 'fetch' },
          credentials: 'same-origin'
        }).then(function (resp) {
          return resp.json().catch(function () { return null; });
        }).then(function (data) {
          if (heroBtn) { heroBtn.disabled = false; }
          if (!data || !data.ok) {
            toggle.checked = !isOnline;
            applyOnlineVisuals(toggle.checked);
            if (hint) { hint.textContent = (data && data.message) ? data.message : 'Could not update status.'; }
            return;
          }
          toggle.checked = !!data.is_online;
          applyOnlineVisuals(!!data.is_online);
          if (hint) { hint.textContent = data.message || ''; }
        }).catch(function () {
          if (heroBtn) { heroBtn.disabled = false; }
          toggle.checked = !isOnline;
          applyOnlineVisuals(toggle.checked);
          if (hint) { hint.textContent = 'Network error. Please retry.'; }
        });
      };

      var triggerWithGeo = function (wantOnline) {
        if (!wantOnline || !navigator.geolocation) {
          sendState(wantOnline, null, null);
          return;
        }
        if (hint) { hint.textContent = lfT('Detecting your location...'); }
        if (heroBtn) { heroBtn.disabled = true; }
        navigator.geolocation.getCurrentPosition(function (pos) {
          sendState(true, pos.coords.latitude, pos.coords.longitude);
        }, function () {
          sendState(true, null, null);
        }, { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 });
      };

      toggle.addEventListener('change', function () {
        triggerWithGeo(toggle.checked);
      });
      if (heroBtn) {
        heroBtn.addEventListener('click', function () {
          if (toggle.disabled) { return; }
          toggle.checked = !toggle.checked;
          triggerWithGeo(toggle.checked);
        });
      }
      if (shareBtn) {
        shareBtn.addEventListener('click', function () {
          if (toggle.disabled) { return; }
          toggle.checked = true;
          triggerWithGeo(true);
        });
      }
    });

    /* -- Dual-Marker Live Tracking Map (booking.php) -------------------- */
    document.querySelectorAll('[data-live-booking-map]').forEach(function (widget) {
      var box = widget.querySelector('[data-map-canvas]');
      var status = widget.querySelector('[data-live-distance]');
      if (!box) { return; }
      whenLeafletReady(function () {
      try {
      if (!window.L) { return; }

      var cLat = parseFloat(widget.dataset.customerLat);
      var cLng = parseFloat(widget.dataset.customerLng);
      var pLat = parseFloat(widget.dataset.providerLat);
      var pLng = parseFloat(widget.dataset.providerLng);
      var hasC = Number.isFinite(cLat) && Number.isFinite(cLng);
      var hasP = Number.isFinite(pLat) && Number.isFinite(pLng);
      if (!hasC && !hasP) { return; }

      var center = hasC ? [cLat, cLng] : [pLat, pLng];
      var map = L.map(box, { scrollWheelZoom: false }).setView(center, 14);
      invalidateMapSoon(map, box);
      L.tileLayer(widget.dataset.tileUrl || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap'
      }).addTo(map);

      var makePin = function (variant) {
        return L.divIcon({
          className: 'lf-leaflet-icon',
          html: '<span class="lf-map-marker lf-map-marker-' + variant + '"></span>',
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        });
      };

      var pts = [];
      if (hasC) {
        L.marker([cLat, cLng], { icon: makePin('customer') }).addTo(map).bindPopup(lfT('Customer'));
        pts.push([cLat, cLng]);
      }
      if (hasP) {
        L.marker([pLat, pLng], { icon: makePin('online') }).addTo(map).bindPopup(lfT('Provider'));
        pts.push([pLat, pLng]);
      }
      if (hasC && hasP) {
        L.polyline(pts, { color: '#2563eb', weight: 3, dashArray: '6, 8' }).addTo(map);
        map.fitBounds(L.latLngBounds(pts).pad(0.25), { maxZoom: 15 });
        var km = map.distance([cLat, cLng], [pLat, pLng]) / 1000;
        if (status) {
          status.textContent = km.toFixed(1) + ' km apart';
        }
      }
      } catch (err) { console.error('[LocalFix] booking map error:', err); }
      });
    });

    /* -- Lightweight Booking Chat Inbox ([data-booking-chat]) ----------- */
    document.querySelectorAll('[data-booking-chat]').forEach(function (widget) {
      var box = widget.querySelector('[data-chat-messages]');
      var form = widget.querySelector('[data-chat-form]');
      var input = widget.querySelector('[data-chat-input]');
      var sendBtn = widget.querySelector('[data-chat-send]');
      var statusEl = widget.querySelector('[data-chat-status]');
      var endpoint = widget.dataset.endpoint || 'booking_chat.php';
      var bookingId = widget.dataset.bookingId || '0';
      var pollActive = widget.dataset.poll === 'true';
      if (!box || bookingId === '0') { return; }

      var lastId = 0;
      var renderedIds = {};
      var fetching = false;

      var appendMessages = function (items) {
        if (!Array.isArray(items) || !items.length) { return; }
        var placeholder = box.querySelector('[data-chat-empty]');
        if (placeholder) { placeholder.remove(); }

        items.forEach(function (msg) {
          if (renderedIds[msg.id]) { return; }
          renderedIds[msg.id] = true;
          if (msg.id > lastId) { lastId = msg.id; }

          var wrap = document.createElement('div');
          wrap.className = 'lf-chat-msg ' + (msg.is_mine ? 'is-mine' : 'is-theirs');

          var text = document.createElement('div');
          text.textContent = msg.message || '';

          var meta = document.createElement('div');
          meta.className = 'lf-chat-meta';
          meta.textContent = (msg.is_mine ? 'You' : (msg.sender_name || 'User')) + ' · ' + (msg.time_label || '');

          wrap.append(text, meta);
          box.appendChild(wrap);
        });
        box.scrollTop = box.scrollHeight;
      };

      var loadMessages = function () {
        if (fetching) { return; }
        fetching = true;
        fetch(endpoint + '?booking_id=' + encodeURIComponent(bookingId) + '&after_id=' + encodeURIComponent(String(lastId)), {
          credentials: 'same-origin'
        }).then(function (resp) { return resp.ok ? resp.json() : null; })
          .then(function (data) {
            if (!data || !data.ok) { return; }
            if (data.migration_pending) {
              if (statusEl) { statusEl.textContent = 'Run SQL migration to enable live chat.'; }
              pollActive = false;
              return;
            }
            if (Array.isArray(data.messages) && data.messages.length) {
              appendMessages(data.messages);
            } else if (lastId === 0 && !box.querySelector('[data-chat-empty]')) {
              var empty = document.createElement('div');
              empty.className = 'small text-muted-2 text-center my-auto';
              empty.dataset.chatEmpty = '1';
              empty.textContent = 'No messages yet. Say hello to coordinate arrival.';
              box.appendChild(empty);
            }
          })
          .finally(function () { fetching = false; });
      };

      if (form && input) {
        form.addEventListener('submit', function (evt) {
          evt.preventDefault();
          var text = input.value.trim();
          if (!text) { return; }
          if (sendBtn) { sendBtn.disabled = true; }
          if (statusEl) { statusEl.textContent = ''; }

          var fd = new FormData(form);
          fetch(endpoint, {
            method: 'POST',
            body: fd,
            credentials: 'same-origin'
          }).then(function (resp) { return resp.json().catch(function () { return null; }); })
            .then(function (data) {
              if (!data || !data.ok) {
                if (statusEl) { statusEl.textContent = (data && data.message) ? data.message : 'Could not send message.'; }
                return;
              }
              input.value = '';
              if (data.message) { appendMessages([data.message]); }
            })
            .catch(function () {
              if (statusEl) { statusEl.textContent = 'Network error. Please try again.'; }
            })
            .finally(function () {
              if (sendBtn) { sendBtn.disabled = false; }
              input.focus();
            });
        });
      }

      loadMessages();
      if (pollActive) {
        setInterval(function () {
          if (!document.hidden) { loadMessages(); }
        }, 8000);
      }
    });

  });
})();
