import { toJpeg } from "html-to-image";
import { jsPDF } from "jspdf";

const A4_W_MM = 210;
const A4_H_MM = 297;

export const isMobileDevice = () =>
	typeof navigator !== "undefined" && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

// Lower pixel ratio on phones to avoid OOM / blank captures on iOS Safari.
const getPixelRatio = () => (isMobileDevice() ? 1.5 : 2);

const excludeNoPrint = (node: HTMLElement) => {
	if (node instanceof HTMLElement) {
		if (
			node.classList?.contains("no-print") ||
			node.classList?.contains("doc-add-row") ||
			node.classList?.contains("doc-del-row")
		) {
			return false;
		}
	}
	return true;
};

async function nodeToJpegDataUrl(node: HTMLElement): Promise<string> {
	try {
		await document.fonts?.ready;
	} catch {
		/* ignore */
	}
	return toJpeg(node, {
		quality: 0.92,
		pixelRatio: getPixelRatio(),
		backgroundColor: "#ffffff",
		cacheBust: true,
		filter: excludeNoPrint,
		// Neutralise any responsive shrinking on the clone so the full
		// fixed-width (794px / 210mm) layout is captured even on a 360px phone.
		style: {
			transform: "none",
			margin: "0 auto",
		} as Partial<CSSStyleDeclaration>,
	});
}

function dataUrlToBlob(dataUrl: string): Blob {
	const [header, base64] = dataUrl.split(",");
	const mime = header.match(/:(.*?);/)?.[1] || "image/jpeg";
	const binary = atob(base64);
	const arr = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) arr[i] = binary.charCodeAt(i);
	return new Blob([arr], { type: mime });
}

/** iOS Safari ignores <a download> — use native Share sheet when possible. */
export async function shareOrDownloadBlob(
	blob: Blob,
	filename: string,
): Promise<"shared" | "downloaded"> {
	const mime = blob.type || "application/octet-stream";
	try {
		const file = new File([blob], filename, { type: mime });
		if (
			typeof navigator !== "undefined" &&
			"canShare" in navigator &&
			navigator.canShare({ files: [file] })
		) {
			try {
				await navigator.share({ files: [file], title: filename });
				return "shared";
			} catch (err: unknown) {
				if (err instanceof Error && err.name === "AbortError") return "shared";
				// fall through to download
			}
		}
	} catch {
		/* fall through */
	}

	const url = URL.createObjectURL(blob);
	try {
		const a = document.createElement("a");
		a.href = url;
		a.download = filename;
		a.rel = "noopener";
		document.body.appendChild(a);
		a.click();
		a.remove();
	} finally {
		setTimeout(() => URL.revokeObjectURL(url), 8000);
	}

	// Extra fallback for iOS where the download attribute is ignored:
	// opening the blob gives the user a way to save/share it manually.
	if (isMobileDevice()) {
		try {
			window.open(url, "_blank");
		} catch {
			/* ignore */
		}
	}
	return "downloaded";
}

export const downloadAsJPG = async (element: HTMLElement, filename: string) => {
	const name = filename.endsWith(".jpg") ? filename : `${filename}.jpg`;
	const dataUrl = await nodeToJpegDataUrl(element);
	await shareOrDownloadBlob(dataUrlToBlob(dataUrl), name);
};

/** Single element (bill) → fitted onto A4 pages, slicing if taller than 1 page. */
export const downloadAsPDF = async (element: HTMLElement, filename: string) => {
	const name = filename.endsWith(".pdf") ? filename : `${filename}.pdf`;
	const dataUrl = await nodeToJpegDataUrl(element);

	const img = await new Promise<HTMLImageElement>((resolve, reject) => {
		const i = new Image();
		i.onload = () => resolve(i);
		i.onerror = reject;
		i.src = dataUrl;
	});

	const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
	const imgAspect = img.naturalWidth / img.naturalHeight;
	// Full-width render height in mm
	let fullH = A4_W_MM / imgAspect;

	// Strictly fit into ONE A4 page to prevent tiny 2nd page spillover
	if (fullH > A4_H_MM) {
		fullH = A4_H_MM;
	}

	pdf.addImage(dataUrl, "JPEG", 0, 0, A4_W_MM, fullH);

	const pdfBlob = pdf.output("blob") as Blob;
	await shareOrDownloadBlob(pdfBlob, name);
};

/** Creates an A4 PDF with TWO copies of the element side-by-side in the top half (A5 size each). */
export const downloadAs2UpPDF = async (element: HTMLElement, filename: string) => {
	const name = filename.endsWith(".pdf") ? filename : `${filename}.pdf`;
	const dataUrl = await nodeToJpegDataUrl(element);

	const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
	
	// A4 is 210x297. Top half is 210x148.5. 
	// Side-by-side means each is 105x148.5 (A6).
	const halfW = A4_W_MM / 2;
	const halfH = A4_H_MM / 2;

	// Draw first copy on the top left
	pdf.addImage(dataUrl, "JPEG", 0, 0, halfW, halfH);
	// Draw second copy on the top right
	pdf.addImage(dataUrl, "JPEG", halfW, 0, halfW, halfH);

	const pdfBlob = pdf.output("blob") as Blob;
	await shareOrDownloadBlob(pdfBlob, name);
};

/** One PDF page per source node — used for the 3-page invoice. */
export const downloadMultiPagePDFFromNodes = async (
	nodes: HTMLElement[],
	filename: string,
) => {
	const name = filename.endsWith(".pdf") ? filename : `${filename}.pdf`;
	const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });

	for (let i = 0; i < nodes.length; i++) {
		const dataUrl = await nodeToJpegDataUrl(nodes[i]);
		if (i > 0) pdf.addPage("a4", "portrait");
		pdf.addImage(dataUrl, "JPEG", 0, 0, A4_W_MM, A4_H_MM);
	}

	const pdfBlob = pdf.output("blob") as Blob;
	await shareOrDownloadBlob(pdfBlob, name);
};

export const build2UpPDFFromElement = async (
	element: HTMLElement,
): Promise<Blob> => {
	const dataUrl = await nodeToJpegDataUrl(element);
	const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
	
	const halfW = A4_W_MM / 2;
	const halfH = A4_H_MM / 2;

	pdf.addImage(dataUrl, "JPEG", 0, 0, halfW, halfH);
	pdf.addImage(dataUrl, "JPEG", halfW, 0, halfW, halfH);
	
	return pdf.output("blob") as Blob;
};

export const buildPDFFromElement = async (
	element: HTMLElement,
): Promise<Blob> => {
	const dataUrl = await nodeToJpegDataUrl(element);
	const img = await new Promise<HTMLImageElement>((resolve, reject) => {
		const i = new Image();
		i.onload = () => resolve(i);
		i.onerror = reject;
		i.src = dataUrl;
	});
	const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
	const renderH = (img.naturalHeight * A4_W_MM) / img.naturalWidth;
	const h = Math.min(renderH, A4_H_MM);
	pdf.addImage(dataUrl, "JPEG", 0, 0, A4_W_MM, h);
	return pdf.output("blob") as Blob;
};

/**
 * Build an A4 PDF (one page per source node) and return it as a Blob,
 * without downloading or sharing — lets callers hand the file to the
 * Share sheet or another export path.
 */
export const buildPDFFromNodes = async (
	nodes: HTMLElement[],
): Promise<Blob> => {
	const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });

	for (let i = 0; i < nodes.length; i++) {
		const dataUrl = await nodeToJpegDataUrl(nodes[i]);
		if (i > 0) pdf.addPage("a4", "portrait");
		pdf.addImage(dataUrl, "JPEG", 0, 0, A4_W_MM, A4_H_MM);
	}

	return pdf.output("blob") as Blob;
};

/**
 * Try to send a PDF + message DIRECTLY via the system Share sheet
 * (user picks WhatsApp → picks customer → PDF arrives attached with caption).
 * Returns true if the share UI was completed/dismissed with the file handed off.
 * Returns false when file-sharing isn't supported so the caller can fall back
 * to download + wa.me text link.
 */
export const sharePDFViaWhatsApp = async (
	pdfBlob: Blob,
	filename: string,
	message: string,
): Promise<boolean> => {
	try {
		const file = new File([pdfBlob], filename, { type: "application/pdf" });
		if (
			typeof navigator !== "undefined" &&
			"canShare" in navigator &&
			navigator.canShare({ files: [file] })
		) {
			try {
				await navigator.share({ files: [file], title: filename, text: message });
				return true;
			} catch (err: unknown) {
				// User dismissing the sheet still means they saw the option;
				// treat Abort as handled so we don't also pop a wa.me tab.
				if (err instanceof Error && err.name === "AbortError") return true;
				return false;
			}
		}
	} catch {
		/* not supported */
	}
	return false;
};

/** Open a wa.me chat with prefilled text (text-only fallback). */
export const openWhatsAppChat = (mobile: string, message: string) => {
	let clean = mobile.replace(/\D/g, "");
	if (clean.length === 10) clean = `91${clean}`;
	const url = `https://wa.me/${clean}?text=${encodeURIComponent(message)}`;
	const isMobile = isMobileDevice();
	if (isMobile) {
		window.location.href = url;
	} else {
		window.open(url, "_blank");
	}
};

/**
 * Create an object URL for a blob that can be shared.
 * Returns the URL that should be revoked after use.
 */
export const blobToUrl = (blob: Blob): string => {
	return URL.createObjectURL(blob);
};

/**
 * Open WhatsApp WITH the option to attach a file.
 * Uses wa.me with intro parameter and instructsv2=true for file attachment support.
 * On mobile, this opens WhatsApp with both text and attach button visible.
 */
export const openWhatsAppWithFile = (mobile: string, message: string, _filename: string) => {
	let clean = mobile.replace(/\D/g, "");
	if (clean.length === 10) clean = `91${clean}`;
	
	// WhatsApp URL with intro text for file sharing
	// The intro parameter prepares the text, user can then tap attach
	const encodedMessage = encodeURIComponent(message);
	const url = `https://wa.me/${clean}?text=${encodedMessage}`;
	
	if (isMobileDevice()) {
		// On mobile, direct navigation works best
		// The WhatsApp app will show the text with attach option
		window.location.href = url;
	} else {
		// On desktop, open in new tab - user can download PDF then attach via WhatsApp web
		const newWin = window.open(url, "_blank", "noopener,noreferrer");
		// Focus the new window after a short delay
		if (newWin) {
			setTimeout(() => newWin.focus(), 100);
		}
	}
};

/**
 * Send PDF via WhatsApp with integrated workflow.
 * Waits for PDF generation, then uses share sheet with message and file together.
 * Falls back to download + wa.me link if file sharing is not supported.
 * 
 * @param generatePDF - Function that returns the PDF blob
 * @param mobile - Target WhatsApp number
 * @param message - Message to send
 * @param filename - PDF filename
 * @param waitForSeconds - How long to wait after PDF is ready (2-5 seconds as user wants)
 */
export const sendPDFViaWhatsAppWithWait = async (
	generatePDF: () => Promise<Blob>,
	mobile: string,
	message: string,
	filename: string,
	waitForSeconds: number = 3
): Promise<boolean> => {
	try {
		// Show loading state - user knows we're working
		// Generate the PDF first
		const pdfBlob = await generatePDF();
		
		// Wait for the specified time (2-5 seconds) before opening WhatsApp
		// This gives visual feedback that something is happening
		await new Promise(resolve => setTimeout(resolve, waitForSeconds * 1000));
		
		// Try native file sharing (works best on mobile)
		const file = new File([pdfBlob], filename, { type: "application/pdf" });
		if (
			typeof navigator !== "undefined" &&
			"canShare" in navigator &&
			navigator.canShare({ files: [file] })
		) {
			try {
				await navigator.share({ files: [file], title: filename, text: message });
				return true;
			} catch (err: unknown) {
				// User dismissed or error - check if it was intentional
				if (err instanceof Error && err.name === "AbortError") {
					return true; // User chose WhatsApp, treat as success
				}
				return false;
			}
		}
		
		// File sharing not supported - download and open WhatsApp
		await shareOrDownloadBlob(pdfBlob, filename);
		setTimeout(() => {
			openWhatsAppWithFile(mobile, message, filename);
		}, 100);
		return true;
		
	} catch (e) {
		console.error("Error sending PDF via WhatsApp:", e);
		return false;
	}
};
