import { useMutation, useQuery } from "convex/react";
import { Camera, type CameraView } from "expo-camera";
import { useEffect, useRef, useState } from "react";
import { Accelerometer } from "expo-sensors";
import { Alert, Vibration } from "react-native";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { userMessage } from "@/utils/errors";

// Same limit as convex/alertMedia.ts
export const MAX_CLIPS = 3;
export const CLIP_SECONDS = 30;

/**
 * Short videos (with sound) of the victim's surroundings, so responders can spot the place
 * when GPS or the address is off. Recorded in the app with the back camera: with autoStart it
 * starts by itself once, right after the SOS, stops at 30 s (or on Stop) and uploads by itself.
 * With resume it starts again on the next screen (responder accepted) if a clip was still running.
 * The screen renders <SurroundingsCamera /> while cameraOn.
 */
export function useSurroundingsRecording(alertId: Id<"alerts"> | undefined, autoStart: boolean, resume = false) {
  const clips = useQuery(api.alertMedia.list, alertId ? { alertId } : "skip");
  const generateUploadUrl = useMutation(api.alertMedia.generateUploadUrl);
  const addRecording = useMutation(api.alertMedia.addRecording);
  const [cameraOn, setCameraOn] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [muted, setMuted] = useState(false);
  const cameraRef = useRef<CameraView>(null);
  const recordingRef = useRef(false);
  const startedRef = useRef(false);
  const [lyingFlat, setLyingFlat] = useState(false);

  // Phone lying flat (e.g. on the ground after a fall): the camera only sees the floor or the sky.
  // Recording carries on (the sound still helps); the card asks whoever is there to lift the phone.
  useEffect(() => {
    if (!cameraOn) return;
    let flatSince = 0;
    const sub = Accelerometer.addListener(({ z }) => {
      if (Math.abs(z) < 0.9) {
        flatSince = 0;
        setLyingFlat(false);
      } else if (!flatSince) {
        flatSince = Date.now();
      } else if (Date.now() - flatSince > 2000) {
        setLyingFlat(true);
      }
    });
    return () => {
      sub.remove();
      setLyingFlat(false);
    };
  }, [cameraOn]);

  // Buzz once each time it starts lying flat, so someone nearby notices the warning
  useEffect(() => {
    if (lyingFlat) Vibration.vibrate(400);
  }, [lyingFlat]);

  async function record() {
    if (!alertId || cameraOn || uploading) return;
    const camera = await Camera.requestCameraPermissionsAsync();
    if (!camera.granted) {
      Alert.alert("Camera needed", "Allow camera access in your phone's Settings to record your surroundings for responders.");
      return;
    }
    // Without the microphone the video is still useful, just silent
    const mic = await Camera.requestMicrophonePermissionsAsync();
    setMuted(!mic.granted);
    setCameraOn(true);
  }

  // Called by the CameraView once its preview runs; recording needs a ready camera
  async function onCameraReady() {
    if (!alertId || recordingRef.current || !cameraRef.current) return;
    recordingRef.current = true;
    let uri: string | undefined;
    try {
      // Resolves at 30 s, on Stop, or when the preview stops (app sent to background, screen left)
      uri = (await cameraRef.current.recordAsync({ maxDuration: CLIP_SECONDS }))?.uri;
    } catch {
      // Nothing recorded; fall through and close the camera
    }
    recordingRef.current = false;
    setCameraOn(false);
    if (uri) await upload(alertId, uri);
  }

  // Camera could not open (e.g. still held by the previous screen): close the card instead of a black preview
  function onMountError() {
    setCameraOn(false);
  }

  function stop() {
    cameraRef.current?.stopRecording();
  }

  async function upload(id: Id<"alerts">, uri: string) {
    setUploading(true);
    try {
      const uploadUrl = await generateUploadUrl({ alertId: id });
      const blob = await (await fetch(uri)).blob();
      const res = await fetch(uploadUrl, {
        method: "POST",
        // iOS records .mov, Android .mp4
        headers: { "Content-Type": uri.toLowerCase().endsWith(".mov") ? "video/quicktime" : "video/mp4" },
        body: blob,
      });
      if (!res.ok) throw new Error("Upload failed.");
      const { storageId } = await res.json();
      await addRecording({ alertId: id, fileId: storageId });
    } catch (err) {
      Alert.alert("Video not sent", userMessage(err, "Please check your connection and try again."));
    } finally {
      setUploading(false);
    }
  }

  // Start once: right after the SOS if it has no recording yet, or to resume one cut short by a screen change
  useEffect(() => {
    if (!autoStart || startedRef.current || clips === undefined || clips.length >= MAX_CLIPS) return;
    if (!resume && clips.length > 0) return;
    startedRef.current = true;
    // Let the SOS screen appear first, so the victim sees their SOS was sent.
    // Not cleared on re-render: a live update of clips must not cancel the one auto start.
    setTimeout(() => { record(); }, 800);
  }, [autoStart, resume, clips]);

  // Callback ref for the CameraView, so the returned object holds no ref object
  function attachCamera(view: CameraView | null) {
    cameraRef.current = view;
  }

  return {
    count: clips?.length ?? 0, cameraOn, uploading, muted, lyingFlat: cameraOn && lyingFlat,
    attachCamera, onCameraReady, onMountError, record, stop,
  };
}
