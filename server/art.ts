import type { Express } from "express";
import path from "path";
import fs from "fs";
import { liveBounty } from "./gameRoutes.js";
import { getProfile, showdownStartedAt } from "./gameStorage.js";

// The villain's showdown pose shows who the culprit is, so, like the voice lines,
// it lives outside the public folder (art/showdown/<bounty id>.webp, named by case
// rather than by suspect) and is only served once the hunter has named the right
// suspect. A public file named after the suspect would let anyone find the culprit
// by asking for each suspect's picture and seeing which one exists.
const ART_DIR = path.resolve(process.env.ART_DIR ?? path.join(process.cwd(), "art"));

export function registerArtRoutes(app: Express) {
  // Rival, vehicle, story and cockpit art share the case unlock. Never cache it across hunter switches.
  app.get("/api/art/boss/:bounty/:file", async (req, res) => {
    const bounty = liveBounty(req.params.bounty);
    const file = req.params.file;
    if (!bounty || !["duel.webp","rig.webp","pilot.webp","stunt.webp","story.webp","gesture.webp","release.webp","stance.webp","acting.webp","crossing.webp","flourish.webp","spill.webp","boarding.webp","flatbed.webp"].includes(file) ||
        !(await getProfile(req.visitorId!)).completedBounties.includes(bounty.id)) return res.status(404).end();
    const root = path.join(ART_DIR, "boss", bounty.id);
    if (!fs.existsSync(path.join(root, file))) return res.status(404).end();
    res.setHeader("Cache-Control", "private, no-store");
    res.sendFile(file, { root });
  });
  app.get("/api/art/showdown/:bounty", async (req, res) => {
    const bounty = liveBounty(req.params.bounty);
    if (!bounty || (await showdownStartedAt(req.visitorId!, bounty.id)) === null) return res.status(404).end();
    const file = path.join(ART_DIR, "showdown", `${bounty.id}.webp`);
    if (!fs.existsSync(file)) return res.status(404).end();
    res.setHeader("Cache-Control", "private, max-age=86400");
    res.sendFile(file);
  });
}
