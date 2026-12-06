import bcrypt from "bcrypt";
import { randomUUID } from "node:crypto";
import { fileTypeFromBuffer } from "file-type";
import supabase from "../db/supabase.js";
import {
    getProfile, updateProfile, getPasswordHash, updatePassword, updatePhotoKey,
} from "../models/settingModel.js";

const photos = supabase.storage.from("profile-photos");
const allowedImages = new Set(["image/jpeg", "image/png", "image/webp"]);
const successMessages = new Map([
    ["profile", "Profile saved."],
    ["password", "Password changed."],
    ["photo", "Profile photo updated."],
]);

const readText = (value) => typeof value === "string" ? value : "";
const isValidBcryptInput = (value) =>
    value.length > 0 && Buffer.byteLength(value, "utf8") <= 72;

async function renderSettings(req, res, status = 200, errorMessage = "") {
    const user = await getProfile(req.session.userId);
    if (!user) return res.sendStatus(404);

    let profilePhotoUrl = "";
    if (user.user_image_key) {
        const { data } = await photos.createSignedUrl(user.user_image_key, 300);
        profilePhotoUrl = data?.signedUrl ?? "";
    }

    return res.set("Cache-Control", "private, no-store")
        .status(status)
        .render("dashboard/settings", {
            title: "Account settings",
            user,
            profilePhotoUrl,
            errorMessage,
            successMessage: status === 200 ? successMessages.get(req.query.saved) : "",
        });
}

export function showSettings(req, res) {
    return renderSettings(req, res);
}

export async function saveProfile(req, res) {
    const userId = req.session.userId;
    const firstName = readText(req.body?.firstName).trim();
    const lastName = readText(req.body?.lastName).trim();
    const email = readText(req.body?.email).trim().toLowerCase();

    if (!firstName || !lastName || firstName.length > 80 || lastName.length > 80
        || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return renderSettings(req, res, 400, "Enter a valid name and email address.");
    }

    const profile = await getProfile(userId);
    if (!profile) return res.sendStatus(404);

    if (email !== profile.user_email.toLowerCase()) {
        const currentPassword = readText(req.body?.currentPassword);
        const hash = await getPasswordHash(userId);
        if (!hash || !isValidBcryptInput(currentPassword)
            || !(await bcrypt.compare(currentPassword, hash))) {
            return renderSettings(req, res, 403, "Enter your current password to change your email.");
        }
    }

    try {
        if (!(await updateProfile(userId, firstName, lastName, email))) {
            return res.sendStatus(404);
        }
        req.session.userName = firstName;
    } catch (error) {
        if (error.code !== "23505") throw error;
        return renderSettings(req, res, 409, "That email address is already in use.");
    }

    return res.redirect(303, "/dashboard/settings?saved=profile#profile-details");
}

export async function savePassword(req, res) {
    const userId = req.session.userId;
    const current = readText(req.body?.currentPassword);
    const next = readText(req.body?.newPassword);
    const confirmation = readText(req.body?.confirmPassword);

    if (!isValidBcryptInput(current) || !isValidBcryptInput(next)
        || next.length < 12 || next !== confirmation) {
        return renderSettings(req, res, 400,
            "Use at least 12 characters for the new password and enter it twice.");
    }

    const oldHash = await getPasswordHash(userId);
    if (!oldHash || !(await bcrypt.compare(current, oldHash))) {
        return renderSettings(req, res, 403, "The current password is incorrect.");
    }

    const newHash = await bcrypt.hash(next, 12);
    if (!(await updatePassword(userId, oldHash, newHash))) {
        return renderSettings(req, res, 409, "Your password changed. Please try again.");
    }

    return res.redirect(303, "/dashboard/settings?saved=password#password");
}

export async function savePhoto(req, res) {
    const userId = req.session.userId;
    const image = req.file
        ? await fileTypeFromBuffer(req.file.buffer).catch(() => undefined)
        : undefined;

    if (!image || !allowedImages.has(image.mime)) {
        return renderSettings(req, res, 400, "Choose a JPG, PNG, or WebP image.");
    }

    const key = `${userId}/${randomUUID()}.${image.ext}`;
    const { error } = await photos.upload(key, req.file.buffer, {
        contentType: image.mime,
        upsert: false,
    });

    if (error) return renderSettings(req, res, 502, "The photo upload failed. Please try again.");

    const updated = await updatePhotoKey(userId, key);
    if (!updated) {
        await photos.remove([key]);
        return res.sendStatus(404);
    }
    if (updated.previous_key?.startsWith(`${userId}/`)) {
        await photos.remove([updated.previous_key]);
    }

    return res.redirect(303, "/dashboard/settings?saved=photo#profile-photo");
}