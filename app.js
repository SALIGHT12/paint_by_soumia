const canvas = document.getElementById("paintCanvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });
const frame = document.querySelector(".canvas-frame");
const toolButtons = document.querySelectorAll("[data-tool]");
const sizeSlider = document.getElementById("sizeSlider");
const sizeValue = document.getElementById("sizeValue");
const colorPicker = document.getElementById("colorPicker");
const swatches = document.getElementById("swatches");
const fillShape = document.getElementById("fillShape");
const textInput = document.getElementById("textInput");
const undoBtn = document.getElementById("undoBtn");
const redoBtn = document.getElementById("redoBtn");
const clearBtn = document.getElementById("clearBtn");
const newBtn = document.getElementById("newBtn");
const downloadBtn = document.getElementById("downloadBtn");
const imageLoader = document.getElementById("imageLoader");

const palette = [
  "#111827",
  "#ffffff",
  "#e11d48",
  "#f97316",
  "#facc15",
  "#16a34a",
  "#0ea5e9",
  "#2563eb",
  "#7c3aed",
  "#ec4899",
  "#8b5e34",
  "#64748b",
];

const state = {
  tool: "pencil",
  color: colorPicker.value,
  size: Number(sizeSlider.value),
  drawing: false,
  start: null,
  last: null,
  snapshot: null,
  undoStack: [],
  redoStack: [],
};

function setupCanvas() {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  saveHistory();
  updateHistoryButtons();
}

function saveHistory() {
  state.undoStack.push(canvas.toDataURL("image/png"));
  if (state.undoStack.length > 40) {
    state.undoStack.shift();
  }
  state.redoStack = [];
  updateHistoryButtons();
}

function restoreFromDataUrl(dataUrl) {
  const image = new Image();
  image.onload = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0);
  };
  image.src = dataUrl;
}

function updateHistoryButtons() {
  undoBtn.disabled = state.undoStack.length <= 1;
  redoBtn.disabled = state.redoStack.length === 0;
}

function undo() {
  if (state.undoStack.length <= 1) return;
  state.redoStack.push(state.undoStack.pop());
  restoreFromDataUrl(state.undoStack[state.undoStack.length - 1]);
  updateHistoryButtons();
}

function redo() {
  if (!state.redoStack.length) return;
  const next = state.redoStack.pop();
  state.undoStack.push(next);
  restoreFromDataUrl(next);
  updateHistoryButtons();
}

function getCanvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * canvas.height,
  };
}

function configureStroke() {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = state.tool === "brush" ? state.size * 1.7 : state.size;
  ctx.strokeStyle = state.tool === "eraser" ? "#ffffff" : state.color;
  ctx.fillStyle = state.color;
  ctx.globalCompositeOperation = "source-over";
}

function drawFreehand(point) {
  configureStroke();
  ctx.beginPath();
  ctx.moveTo(state.last.x, state.last.y);
  ctx.lineTo(point.x, point.y);
  ctx.stroke();
  state.last = point;
}

function drawPreview(point) {
  if (!state.snapshot || !state.start) return;

  ctx.putImageData(state.snapshot, 0, 0);
  configureStroke();

  const x = state.start.x;
  const y = state.start.y;
  const width = point.x - x;
  const height = point.y - y;

  ctx.beginPath();

  if (state.tool === "line") {
    ctx.moveTo(x, y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
  }

  if (state.tool === "rectangle") {
    if (fillShape.checked) {
      ctx.fillRect(x, y, width, height);
    }
    ctx.strokeRect(x, y, width, height);
  }

  if (state.tool === "ellipse") {
    ctx.ellipse(
      x + width / 2,
      y + height / 2,
      Math.abs(width / 2),
      Math.abs(height / 2),
      0,
      0,
      Math.PI * 2,
    );
    if (fillShape.checked) {
      ctx.fill();
    }
    ctx.stroke();
  }
}

function floodFill(startX, startY, fillColor) {
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;
  const start = getPixel(data, startX, startY);
  const replacement = hexToRgba(fillColor);

  if (colorsMatch(start, replacement)) return;

  const stack = [[startX, startY]];
  const visited = new Uint8Array(canvas.width * canvas.height);

  while (stack.length) {
    const [x, y] = stack.pop();
    if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) continue;

    const index = y * canvas.width + x;
    if (visited[index]) continue;
    visited[index] = 1;

    if (!colorsMatch(getPixel(data, x, y), start)) continue;

    setPixel(data, x, y, replacement);
    stack.push([x + 1, y]);
    stack.push([x - 1, y]);
    stack.push([x, y + 1]);
    stack.push([x, y - 1]);
  }

  ctx.putImageData(imageData, 0, 0);
}

function getPixel(data, x, y) {
  const index = (y * canvas.width + x) * 4;
  return [data[index], data[index + 1], data[index + 2], data[index + 3]];
}

function setPixel(data, x, y, color) {
  const index = (y * canvas.width + x) * 4;
  data[index] = color[0];
  data[index + 1] = color[1];
  data[index + 2] = color[2];
  data[index + 3] = color[3];
}

function colorsMatch(a, b) {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
}

function hexToRgba(hex) {
  const value = hex.replace("#", "");
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
    255,
  ];
}

function showTextInput(point, pagePoint) {
  textInput.style.display = "block";
  textInput.style.left = `${pagePoint.x}px`;
  textInput.style.top = `${pagePoint.y}px`;
  textInput.style.fontSize = `${Math.max(18, state.size * 2)}px`;
  textInput.value = "";
  textInput.dataset.x = String(point.x);
  textInput.dataset.y = String(point.y);
  textInput.focus();
}

function commitText() {
  if (textInput.style.display !== "block") return;

  const text = textInput.value.trim();
  if (text) {
    configureStroke();
    ctx.font = `${Math.max(18, state.size * 2)}px "Segoe UI", sans-serif`;
    ctx.textBaseline = "top";
    ctx.fillText(text, Number(textInput.dataset.x), Number(textInput.dataset.y));
    saveHistory();
  }

  textInput.style.display = "none";
}

canvas.addEventListener("pointerdown", (event) => {
  commitText();
  canvas.setPointerCapture(event.pointerId);
  const point = getCanvasPoint(event);

  if (state.tool === "fill") {
    floodFill(Math.floor(point.x), Math.floor(point.y), state.color);
    saveHistory();
    return;
  }

  if (state.tool === "text") {
    const frameRect = frame.getBoundingClientRect();
    showTextInput(point, {
      x: event.clientX - frameRect.left,
      y: event.clientY - frameRect.top,
    });
    return;
  }

  state.drawing = true;
  state.start = point;
  state.last = point;
  state.snapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);

  if (state.tool === "pencil" || state.tool === "brush" || state.tool === "eraser") {
    configureStroke();
    ctx.beginPath();
    ctx.arc(point.x, point.y, Math.max(0.5, state.size / 2), 0, Math.PI * 2);
    ctx.fillStyle = state.tool === "eraser" ? "#ffffff" : state.color;
    ctx.fill();
  }
});

canvas.addEventListener("pointermove", (event) => {
  if (!state.drawing) return;
  const point = getCanvasPoint(event);

  if (state.tool === "pencil" || state.tool === "brush" || state.tool === "eraser") {
    drawFreehand(point);
  } else {
    drawPreview(point);
  }
});

canvas.addEventListener("pointerup", (event) => {
  if (!state.drawing) return;
  state.drawing = false;
  const point = getCanvasPoint(event);

  if (state.tool === "line" || state.tool === "rectangle" || state.tool === "ellipse") {
    drawPreview(point);
  }

  saveHistory();
});

canvas.addEventListener("pointercancel", () => {
  state.drawing = false;
  if (state.snapshot) {
    ctx.putImageData(state.snapshot, 0, 0);
  }
});

toolButtons.forEach((button) => {
  button.addEventListener("click", () => {
    commitText();
    state.tool = button.dataset.tool;
    toolButtons.forEach((item) => item.classList.toggle("active", item === button));
  });
});

sizeSlider.addEventListener("input", () => {
  state.size = Number(sizeSlider.value);
  sizeValue.value = state.size;
  sizeValue.textContent = String(state.size);
});

colorPicker.addEventListener("input", () => {
  state.color = colorPicker.value;
  document.querySelectorAll(".swatch").forEach((button) => {
    button.classList.toggle("active", button.dataset.color === state.color);
  });
});

swatches.addEventListener("click", (event) => {
  const target = event.target.closest(".swatch");
  if (!target) return;
  state.color = target.dataset.color;
  colorPicker.value = state.color;
  document.querySelectorAll(".swatch").forEach((button) => {
    button.classList.toggle("active", button === target);
  });
});

undoBtn.addEventListener("click", undo);

redoBtn.addEventListener("click", redo);

clearBtn.addEventListener("click", () => {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  saveHistory();
});

newBtn.addEventListener("click", () => {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  state.undoStack = [];
  state.redoStack = [];
  saveHistory();
});

downloadBtn.addEventListener("click", () => {
  commitText();
  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = "paint-canvas.png";
  link.click();
});

imageLoader.addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    const image = new Image();
    image.onload = () => {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const scale = Math.min(canvas.width / image.width, canvas.height / image.height);
      const width = image.width * scale;
      const height = image.height * scale;
      const x = (canvas.width - width) / 2;
      const y = (canvas.height - height) / 2;
      ctx.drawImage(image, x, y, width, height);
      saveHistory();
      imageLoader.value = "";
    };
    image.src = reader.result;
  };
  reader.readAsDataURL(file);
});

textInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    commitText();
  }

  if (event.key === "Escape") {
    textInput.style.display = "none";
  }
});

textInput.addEventListener("blur", commitText);

window.addEventListener("keydown", (event) => {
  const modifierPressed = event.metaKey || event.ctrlKey;
  if (!modifierPressed || event.altKey) return;

  const key = event.key.toLowerCase();
  if (key === "z" && !event.shiftKey) {
    event.preventDefault();
    commitText();
    undo();
  }

  if ((key === "z" && event.shiftKey) || key === "y") {
    event.preventDefault();
    commitText();
    redo();
  }
});

palette.forEach((color) => {
  const button = document.createElement("button");
  button.className = "swatch";
  button.type = "button";
  button.dataset.color = color;
  button.style.background = color;
  button.title = color;
  button.setAttribute("aria-label", color);
  button.classList.toggle("active", color === state.color);
  swatches.appendChild(button);
});

setupCanvas();
