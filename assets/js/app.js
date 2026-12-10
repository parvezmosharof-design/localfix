/* =====================================================================
   LocalFix - client side behaviour
   Progressive enhancement only: every action works without JavaScript.
   ===================================================================== */

(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {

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

    /* -- Booking date: keep the time picker sensible --------------------- */
    var dateField = document.querySelector('[data-booking-date]');
    var timeField = document.querySelector('[data-booking-time]');
    if (dateField && timeField) {
      var today = new Date();
      var iso = function (d) {
        return d.getFullYear() + '-' +
               String(d.getMonth() + 1).padStart(2, '0') + '-' +
               String(d.getDate()).padStart(2, '0');
      };
      var setDayBounds = function () {
        var max = new Date(today.getTime());
        max.setDate(max.getDate() + 60);
        dateField.max = iso(max);
        if (!dateField.value) { dateField.value = iso(today); }
        // Business hours: 08:00 - 20:00
        if (!timeField.value) { timeField.value = '10:00'; }
      };
      setDayBounds();
      dateField.addEventListener('change', setDayBounds);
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
      if (!mapElement || !window.L) {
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

  });
})();
