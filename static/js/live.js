(function () {
  "use strict";

  const TABS = ["イベント", "アーティスト", "会場"];
  const COLLAPSE_ONCE_THRESHOLD = 60;

  function parseLiveData() {
    const el = document.getElementById("live-data");
    if (!el) return null;
    try {
      return JSON.parse(el.textContent || "");
    } catch (_err) {
      return null;
    }
  }

  function resolveArtistNames(aliases, name) {
    return aliases[name] || [name];
  }

  function formatEventTitle(event) {
    return event.v ? event.t + " at " + event.v : event.t;
  }

  function collectYears(events) {
    const seen = new Set();
    events.forEach(function (event) {
      seen.add(event.y);
    });
    return Array.from(seen).sort(function (a, b) {
      return b - a;
    });
  }

  function sortEventsNewestFirst(events) {
    return events
      .map(function (event, index) {
        return { event: event, index: index };
      })
      .sort(function (a, b) {
        return (
          b.event.y - a.event.y ||
          b.event.m - a.event.m ||
          b.event.d - a.event.d ||
          b.index - a.index
        );
      })
      .map(function (entry) {
        return entry.event;
      });
  }

  function aggregateByPeriod(events, aliases, selectedYear) {
    const filtered = selectedYear
      ? events.filter(function (event) {
          return event.y === selectedYear;
        })
      : events;

    const artists = new Map();
    const venues = new Map();

    filtered.forEach(function (event) {
      const uniqueArtists = new Set();
      event.a.forEach(function (rawName) {
        resolveArtistNames(aliases, rawName).forEach(function (canonical) {
          uniqueArtists.add(canonical);
        });
      });

      uniqueArtists.forEach(function (artist) {
        const list = artists.get(artist);
        if (list) {
          list.push(event);
        } else {
          artists.set(artist, [event]);
        }
      });

      if (event.g) {
        const list = venues.get(event.g);
        if (list) {
          list.push(event);
        } else {
          venues.set(event.g, [event]);
        }
      }
    });

    return { events: filtered, artists: artists, venues: venues };
  }

  function closeOpenDetails(root) {
    root.querySelectorAll(".live-detail").forEach(function (detail) {
      detail.remove();
    });
    root
      .querySelectorAll('[data-detail-trigger][aria-expanded="true"]')
      .forEach(function (button) {
        button.setAttribute("aria-expanded", "false");
      });
  }

  function findRowEndButton(button) {
    let cursor = button;
    const rowBottom = button.getBoundingClientRect().bottom;
    while (
      cursor.nextElementSibling &&
      cursor.nextElementSibling.getBoundingClientRect().top < rowBottom - 4
    ) {
      cursor = cursor.nextElementSibling;
    }
    return cursor;
  }

  function buildEventListDetail(events, canonicalName, aliases, selectedYear) {
    const detail = document.createElement("div");
    detail.className = selectedYear
      ? "live-detail live-detail--year"
      : "live-detail";

    const list = document.createElement("ul");
    sortEventsNewestFirst(events).forEach(function (event) {
      const item = document.createElement("li");

      const dateSpan = document.createElement("span");
      dateSpan.textContent =
        (selectedYear ? "" : event.y + "/") + event.m + "/" + event.d;

      const infoSpan = document.createElement("span");
      infoSpan.append(document.createTextNode(formatEventTitle(event)));

      event.a.forEach(function (rawName) {
        if (aliases[rawName] && aliases[rawName].includes(canonicalName)) {
          const aliasEl = document.createElement("b");
          aliasEl.className = "live-alias";
          aliasEl.textContent = rawName;
          infoSpan.append(aliasEl);
        }
      });

      item.append(dateSpan, infoSpan);
      list.append(item);
    });

    detail.append(list);
    return detail;
  }

  function buildLineupDetail(artists) {
    const detail = document.createElement("div");
    detail.className = "live-detail";

    const list = document.createElement("ul");
    list.className = "live-lineup";
    artists.forEach(function (artist) {
      const item = document.createElement("li");
      item.textContent = artist;
      list.append(item);
    });

    detail.append(list);
    return detail;
  }

  function renderButtonGroup(container, items, activeValue, onSelect) {
    container.textContent = "";
    items.forEach(function (entry) {
      const value = entry[0];
      const label = entry[1];
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.setAttribute("aria-pressed", String(value === activeValue));
      button.addEventListener("click", function () {
        onSelect(value, label);
      });
      container.append(button);
    });
  }

  function renderSummary(container, counts) {
    container.textContent = "";
    counts.forEach(function (entry) {
      const p = document.createElement("p");
      p.textContent = entry[0] + entry[1];
      container.append(p);
    });
  }

  function renderPoster(container, map, aliases, selectedYear, root) {
    const sorted = Array.from(map.entries()).sort(function (a, b) {
      return b[1].length - a[1].length;
    });
    if (sorted.length === 0) return;

    const maxCount = sorted[0][1].length;
    const tiers = new Map();
    sorted.forEach(function (entry) {
      const count = entry[1].length;
      const group = tiers.get(count);
      if (group) {
        group.push(entry);
      } else {
        tiers.set(count, [entry]);
      }
    });

    tiers.forEach(function (entries, count) {
      const ratio = count / maxCount;
      const tier = document.createElement("div");
      tier.className =
        "live-tier" +
        (count === 1
          ? " live-tier--one"
          : ratio < 0.45
            ? " live-tier--small"
            : "");
      tier.style.setProperty("--r", String(ratio));

      entries.forEach(function (entry) {
        const name = entry[0];
        const eventList = entry[1];
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.detailTrigger = "";
        button.setAttribute("aria-expanded", "false");
        button.append(document.createTextNode(name));
        if (count > 1) {
          const sup = document.createElement("sup");
          sup.textContent = String(count);
          button.append(sup);
        }

        button.addEventListener("click", function () {
          const isOpen = button.getAttribute("aria-expanded") === "true";
          closeOpenDetails(root);
          if (isOpen) return;

          button.setAttribute("aria-expanded", "true");
          const rowEnd = findRowEndButton(button);
          const detail = buildEventListDetail(
            eventList,
            name,
            aliases,
            selectedYear
          );
          rowEnd.after(detail);
        });

        tier.append(button);
      });

      if (
        count === 1 &&
        maxCount > 1 &&
        entries.length > COLLAPSE_ONCE_THRESHOLD
      ) {
        const tierId = "live-once-tier";
        tier.id = tierId;
        tier.hidden = true;

        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "live-more";
        toggle.textContent = "1回 " + entries.length + "組";
        toggle.setAttribute("aria-expanded", "false");
        toggle.setAttribute("aria-controls", tierId);
        toggle.addEventListener("click", function () {
          tier.hidden = !tier.hidden;
          toggle.setAttribute("aria-expanded", String(!tier.hidden));
        });

        container.append(toggle);
      }

      container.append(tier);
    });
  }

  function renderEventList(container, events, selectedYear, root) {
    let previousMonth = "";

    sortEventsNewestFirst(events).forEach(function (event) {
      const monthKey = event.y + "/" + event.m;
      if (monthKey !== previousMonth) {
        const heading = document.createElement("h2");
        heading.className = "live-month";
        heading.textContent = selectedYear ? String(event.m) : monthKey;
        container.append(heading);
        previousMonth = monthKey;
      }

      const row = document.createElement("div");
      row.className = "live-event";

      const dayEl = document.createElement("b");
      dayEl.textContent = String(event.d);

      const titleEl = document.createElement("span");
      titleEl.textContent = formatEventTitle(event);

      if (event.a.length > 0) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.detailTrigger = "";
        button.setAttribute("aria-expanded", "false");
        button.append(dayEl, titleEl);

        button.addEventListener("click", function () {
          const isOpen = button.getAttribute("aria-expanded") === "true";
          closeOpenDetails(root);
          if (isOpen) return;

          button.setAttribute("aria-expanded", "true");
          button.after(buildLineupDetail(event.a));
        });

        row.append(button);
      } else {
        const paragraph = document.createElement("p");
        paragraph.append(dayEl, titleEl);
        row.append(paragraph);
      }

      container.append(row);
    });
  }

  function initLiveLog() {
    const root = document.getElementById("live-root");
    const data = parseLiveData();
    if (!root || !data || !Array.isArray(data.events)) return;

    const events = data.events;
    const aliases = data.aliases || {};
    const yearOptions = [[0, "すべて"]].concat(
      collectYears(events).map(function (year) {
        return [year, String(year)];
      })
    );
    const tabOptions = TABS.map(function (tab) {
      return [tab, tab];
    });

    let activeTab = TABS[0];
    let selectedYear = 0;

    root.textContent = "";

    const controls = document.createElement("div");
    controls.className = "live-controls";

    const tabsEl = document.createElement("div");
    tabsEl.className = "live-controls__group";
    tabsEl.setAttribute("role", "group");
    tabsEl.setAttribute("aria-label", "表示切替");

    const yearsEl = document.createElement("div");
    yearsEl.className = "live-controls__group";
    yearsEl.setAttribute("role", "group");
    yearsEl.setAttribute("aria-label", "年");

    controls.append(tabsEl, yearsEl);

    const summaryEl = document.createElement("div");
    summaryEl.className = "live-summary";

    const listEl = document.createElement("div");
    listEl.className = "live-list";

    root.append(controls, summaryEl, listEl);

    function refocusButton(container, label) {
      const target = Array.from(container.children).find(function (child) {
        return child.textContent === label;
      });
      if (target) target.focus();
    }

    function render() {
      renderButtonGroup(tabsEl, tabOptions, activeTab, function (value, label) {
        activeTab = value;
        render();
        refocusButton(tabsEl, label);
      });

      renderButtonGroup(
        yearsEl,
        yearOptions,
        selectedYear,
        function (value, label) {
          selectedYear = value;
          render();
          refocusButton(yearsEl, label);
        }
      );

      const aggregated = aggregateByPeriod(events, aliases, selectedYear);
      renderSummary(summaryEl, [
        [aggregated.events.length, "本"],
        [aggregated.artists.size, "組"],
        [aggregated.venues.size, "会場"],
      ]);

      listEl.textContent = "";
      if (activeTab === "アーティスト") {
        renderPoster(listEl, aggregated.artists, aliases, selectedYear, root);
      } else if (activeTab === "会場") {
        renderPoster(listEl, aggregated.venues, aliases, selectedYear, root);
      } else {
        renderEventList(listEl, aggregated.events, selectedYear, root);
      }
    }

    render();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initLiveLog);
  } else {
    initLiveLog();
  }
})();
