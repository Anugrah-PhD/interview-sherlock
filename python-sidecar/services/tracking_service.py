"""
============================================
Tracking Service - Persistent participant IDs
============================================
Maps detected faces across frames to persistent
participant identities using face embeddings.
Computes candidate probability scores.
============================================
"""

import numpy as np
from typing import Optional
from difflib import SequenceMatcher


class TrackingService:
    def __init__(self):
        self._tracks = {}  # meeting_id -> {track_id: track_data}
        self._next_id = {}  # meeting_id -> next participant number
        self._embedding_threshold = 0.35  # Lower for video call faces (small/compressed)

    def update_tracks(self, meeting_id: str, timestamp: float, faces: list, names: list, eye_data: dict) -> list:
        """
        Update participant tracks with new frame data.
        Returns list of participant dicts for the meeting.
        """
        if meeting_id not in self._tracks:
            self._tracks[meeting_id] = {}
            self._next_id[meeting_id] = 1

        tracks = self._tracks[meeting_id]

        # Match each detected face to an existing track or create new
        matched_track_ids = set()

        for i, face in enumerate(faces):
            embedding = face.get("embedding")
            name = names[i]["name"] if i < len(names) else ""
            bbox = face["bbox"]
            face_confidence = face.get("confidence", 0)

            best_match_id = None
            best_score = 0

            if embedding is not None:
                emb_array = np.array(embedding)
                for tid, track in tracks.items():
                    if tid in matched_track_ids:
                        continue
                    score = 0
                    # Embedding similarity
                    if track.get("embedding") is not None:
                        sim = self._cosine_similarity(emb_array, np.array(track["embedding"]))
                        score = sim

                    # Bbox proximity bonus (same screen region = likely same person)
                    if track.get("currentBbox"):
                        cx = (bbox[0]+bbox[2])/2
                        cy = (bbox[1]+bbox[3])/2
                        tx = (track["currentBbox"][0]+track["currentBbox"][2])/2
                        ty = (track["currentBbox"][1]+track["currentBbox"][3])/2
                        dist = ((cx-tx)**2 + (cy-ty)**2)**0.5
                        if dist < 150:  # Within 150px
                            score += 0.2

                    if score > self._embedding_threshold and score > best_score:
                        best_score = score
                        best_match_id = tid

            # Fallback: match by bbox proximity alone (for when embeddings are weak)
            if best_match_id is None:
                for tid, track in tracks.items():
                    if tid in matched_track_ids:
                        continue
                    if track.get("currentBbox"):
                        cx = (bbox[0]+bbox[2])/2
                        cy = (bbox[1]+bbox[3])/2
                        tx = (track["currentBbox"][0]+track["currentBbox"][2])/2
                        ty = (track["currentBbox"][1]+track["currentBbox"][3])/2
                        dist = ((cx-tx)**2 + (cy-ty)**2)**0.5
                        if dist < 80:  # Very close = same person
                            best_match_id = tid
                            break

            # Fallback: match by name similarity
            if best_match_id is None and name:
                for tid, track in tracks.items():
                    if tid in matched_track_ids:
                        continue
                    for existing_name in track.get("displayNames", []):
                        sim = SequenceMatcher(None, name.lower(), existing_name.lower()).ratio()
                        if sim > 0.7:
                            best_match_id = tid
                            break
                    if best_match_id:
                        break

            if best_match_id:
                # Update existing track
                track = tracks[best_match_id]
                track["lastSeenAt"] = timestamp
                track["cameraOn"] = True
                track["currentBbox"] = bbox
                track["totalFramesSeen"] = track.get("totalFramesSeen", 0) + 1
                if embedding is not None:
                    if track.get("embedding") is not None:
                        old = np.array(track["embedding"])
                        new = np.array(embedding)
                        track["embedding"] = (0.8 * old + 0.2 * new).tolist()
                    else:
                        track["embedding"] = embedding
                if name and name not in track.get("displayNames", []):
                    track["displayNames"].append(name)
                matched_track_ids.add(best_match_id)
            else:
                # Create new track
                tid = f"P{self._next_id[meeting_id]}"
                self._next_id[meeting_id] += 1
                tracks[tid] = {
                    "id": tid,
                    "displayNames": [name] if name else [],
                    "embedding": embedding,
                    "firstSeenAt": timestamp,
                    "lastSeenAt": timestamp,
                    "cameraOn": True,
                    "currentBbox": bbox,
                    "candidateProbability": 0,
                    "interviewerProbability": 0,
                    "observerProbability": 0,
                    "totalFramesSeen": 1,
                    "totalSpeakingTime": 0,
                }
                matched_track_ids.add(tid)

        # Mark unmatched tracks as camera-off
        for tid, track in tracks.items():
            if tid not in matched_track_ids:
                if timestamp - track.get("lastSeenAt", 0) > 5:
                    track["cameraOn"] = False

        # Recompute candidate probabilities
        self._compute_probabilities(tracks, timestamp)

        # Return clean dicts (no numpy arrays)
        return [self._clean_track(t) for t in tracks.values()]

    def _compute_probabilities(self, tracks: dict, current_time: float):
        """
        Compute candidate probability for each participant.
        Heuristics:
        - Longest visible → likely candidate (they stay on screen)
        - Has display name → bonus
        - Most frames seen → bonus
        """
        if not tracks:
            return

        total_frames = sum(t.get("totalFramesSeen", 1) for t in tracks.values())

        for tid, track in tracks.items():
            score = 0.0

            # Visibility ratio (who's on screen most)
            frames = track.get("totalFramesSeen", 1)
            visibility = frames / max(total_frames, 1)
            score += visibility * 0.5

            # Has a display name
            if track.get("displayNames"):
                score += 0.15

            # Still on camera right now
            if track.get("cameraOn"):
                score += 0.1

            # Duration on screen
            duration = track.get("lastSeenAt", 0) - track.get("firstSeenAt", 0)
            if duration > 30:
                score += 0.1
            if duration > 120:
                score += 0.15

            track["candidateProbability"] = min(score, 0.99)
            track["interviewerProbability"] = max(0, 1 - score - 0.1)
            track["observerProbability"] = max(0, 0.1 - (score * 0.1))

    @staticmethod
    def _clean_track(track: dict) -> dict:
        """Remove numpy arrays and heavy data from track for JSON response."""
        clean = {k: v for k, v in track.items() if k != "embedding"}
        # Ensure bbox is plain list
        if "currentBbox" in clean:
            bbox = clean["currentBbox"]
            if hasattr(bbox, "tolist"):
                clean["currentBbox"] = bbox.tolist()
        return clean

    @staticmethod
    def _cosine_similarity(a: np.ndarray, b: np.ndarray) -> float:
        """Compute cosine similarity between two vectors."""
        norm_a = np.linalg.norm(a)
        norm_b = np.linalg.norm(b)
        if norm_a == 0 or norm_b == 0:
            return 0
        return float(np.dot(a, b) / (norm_a * norm_b))
