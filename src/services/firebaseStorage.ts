import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { appStorage } from "../firebase";
import { storage } from "./storage";

/**
 * Back up a generated PDF to Firebase Storage and record it in the
 * Dashboard cloud archive. Call with `void` so it never blocks the
 * WhatsApp flow. Returns the download URL, or null if the backup failed.
 *
 * NOTE: The bucket's Firebase Storage rules must allow anonymous
 * read/write (the app no longer uses login). If the project doesn't
 * have a Storage bucket yet, enable one in the Firebase console.
 */
export async function backupPdfToStorage(
	blob: Blob,
	filename: string,
	type: "bill" | "invoice",
	no: string,
): Promise<string | null> {
	try {
		const safeName = filename.replace(/[^a-z0-9._-]/gi, "_");
		const path = `${type}s/${no}/${Date.now()}_${safeName}`;
		const fileRef = ref(appStorage, path);
		await uploadBytes(fileRef, blob, { contentType: "application/pdf" });
		const url = await getDownloadURL(fileRef);

		const kb = blob.size / 1024;
		const size = kb > 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.round(kb)} KB`;

		// Record it so it shows up in the Admin Dashboard cloud archive.
		await storage.saveCloudDoc({
			id: `fb_${Date.now()}`,
			name: filename,
			url,
			format: "pdf",
			size,
			type,
			uploadedAt: Date.now(),
			provider: "firebase",
		});

		return url;
	} catch (e) {
		// Non-fatal: WhatsApp still works even if the backup fails.
		console.error("Firebase Storage backup failed:", e);
		return null;
	}
}
