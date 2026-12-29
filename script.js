const performances = [
  {
    title: "Winter Lantern Vigil",
    date: "January 18",
    location: "North Hall Sanctuary",
    description: "An evening of candlelit choral arrangements and ambient harmonies."
  },
  {
    title: "Frost & Echoes",
    date: "February 9",
    location: "City Conservatory",
    description: "New contemporary pieces featuring chamber choir and strings."
  },
  {
    title: "Spring Thaw Concert",
    date: "March 22",
    location: "Glass Atrium",
    description: "Celebrating the transition of seasons with uplifting vocal works."
  }
];

function renderPerformances() {
  const container = document.getElementById("performance-list");
  if (!container) return;

  container.innerHTML = performances
    .map(
      (event) => `
        <article class="card">
          <h3>${event.title}</h3>
          <p class="meta">${event.date} &bull; ${event.location}</p>
          <p>${event.description}</p>
        </article>
      `
    )
    .join("");
}

function setupJoinForm() {
  const form = document.getElementById("join-form");
  const message = document.getElementById("form-message");
  if (!form || !message) return;

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = document.getElementById("name").value.trim();
    const voice = document.getElementById("voice").value;

    message.textContent = `Thanks, ${name}! We noted your interest in the ${voice} section.`;
    form.reset();
  });
}

function setFooterYear() {
  const yearEl = document.getElementById("year");
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }
}

document.addEventListener("DOMContentLoaded", () => {
  renderPerformances();
  setupJoinForm();
  setFooterYear();
});
