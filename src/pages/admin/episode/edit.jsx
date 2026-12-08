import React, { useEffect, useRef, useState } from "react";
import AdminLayout from "@/components/layout/AdminLayout";
import toast from "react-hot-toast";
import PodcastApi from "@/services/podcastApi";
import { useRouter } from "next/router";
import RichTextEditor from "@/components/admin/episodes/RichTextEditor";
import axios from "axios";
import { assertReadableFile, episodeRequestError, uploadEpisodeMedia } from "@/utils/episodeUpload.mjs";
import { Api } from "@/services/apiClient";
import PageLoader from "@/components/ui/PageLoader";
import SeoFields from "@/components/admin/forms/SeoFields";
import EpisodeContentFields from "@/components/admin/episodes/EpisodeContentFields";
import HostSelector from "@/components/admin/episodes/HostSelector";
import EpisodeRelationsFields from "@/components/admin/episodes/EpisodeRelationsFields";
import EpisodeHeroPhoneFields from "@/components/admin/episodes/EpisodeHeroPhoneFields";
import CategoryTagInput from "@/components/admin/episodes/CategoryTagInput";

export default function Edit() {
  const router = useRouter();
  const { id } = router.query; 
//   console.log("id", id);
  const DESCRIPTION_LIMIT = 200;
  const [loading, setLoading] = useState(false);
  const [fetchLoading, setFetchLoading] = useState(true);
  const [data, setData] = useState(null);
  const [formData, setFormData] = useState({
    title: "",
    slug: "",
    description: "",
    topic: "",
    thumbnail: null,
    homepageThumbnail: null,
    websiteThumbnail: null,
    video: null,
    audio: null,
    audioUrl: "",
    audioSize: 0,
    details: null,
    timestamps: "",
    youtubeUrl: "",
    transcript: "",
    transcriptSyncOffsetMs: 0,
    topicsCovered: "",
    reelLinks: "",
    hostSlugs: [],
    guestHostSlugs: [],
    mimefield: "",
    duration: 0,
    durationInSec: 0,
    episodeNumber: "",
    publishedDate: "",
    scheduledAt: "",
    size: 0,
    isSpotify: false,
    spotifyLink: "",
    isApple: false,
    appleLink: "",
    seoTitle: "",
    seoDescription: "",
    primaryKeyword: "",
    secondaryKeywords: "",
    isFeatured: false,
    relatedEpisodeUuids: [],
    homePageHeroPhone: false,
    heroPhones: [],
    publicationStatus: "PUBLISHED",
  });
  const [thumbnailPreview, setThumbnailPreview] = useState(null); 
  const [homepageThumbnailPreview, setHomepageThumbnailPreview] = useState(null);
  const [websiteThumbnailPreview, setWebsiteThumbnailPreview] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedFileUrl, setUploadedFileUrl] = useState(null);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const videoUploadController = useRef(null);
  const audioUploadController = useRef(null);

  // Audio States
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [audioUploadProgress, setAudioUploadProgress] = useState(0);
  const [uploadedAudioUrl, setUploadedAudioUrl] = useState(null);
  const [hosts, setHosts] = useState([]);
  const [episodes, setEpisodes] = useState([]);
  const [regeneratingTranscript, setRegeneratingTranscript] = useState(false);

  useEffect(() => {
    new PodcastApi().AdminHostGet().then((response) => setHosts(Array.isArray(response?.data?.data) ? response.data.data : [])).catch(() => setHosts([]));
  }, []);
  useEffect(() => { new PodcastApi().AdminEpisodeGetAll().then((response) => setEpisodes(Array.isArray(response?.data?.data) ? response.data.data : [])).catch(() => setEpisodes([])); }, []);

  const handleRegenerateTranscript = async () => {
    if (!id || regeneratingTranscript) return;
    setRegeneratingTranscript(true);
    try {
      const response = await new PodcastApi().EpisodeTranscriptRegenerate(id);
      setData((current) => current ? { ...current, transcriptStatus: response?.data?.data?.status || "QUEUED", transcriptError: null } : current);
      toast.success(response?.data?.message || "Transcript regeneration queued");
    } catch (error) {
      toast.error(error?.response?.data?.message || "Unable to queue transcript regeneration");
    } finally {
      setRegeneratingTranscript(false);
    }
  };

  const validateImageDimensions = (file, requiredWidth, requiredHeight) => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);

      img.onload = () => {
        URL.revokeObjectURL(objectUrl);

        if (img.width === requiredWidth && img.height === requiredHeight) {
          resolve(true);
        } else {
          reject(
            `Thumbnail must be exactly ${requiredWidth} × ${requiredHeight}px. 
            Selected image is ${img.width} × ${img.height}px.`
          );
        }
      };

      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject("Invalid image file");
      };

      img.src = objectUrl;
    });
  };

  const validateWebsiteThumbnail = (file) => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);

      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        const isSixteenByNine = Math.abs((img.width / img.height) - (16 / 9)) < 0.01;
        if (isSixteenByNine && img.width >= 1280 && img.height >= 720) {
          resolve(true);
        } else {
          reject(`Website thumbnail must be 16:9 and at least 1280 × 720 px. Selected image is ${img.width} × ${img.height} px.`);
        }
      };

      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject("Invalid image file");
      };

      img.src = objectUrl;
    });
  };

  const handleQuillChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleChange = async(e) => {
    const { name, value, files, type, checked } = e.target;

     if (type === "checkbox") {
        setFormData((prev) => ({
          ...prev,
          [name]: checked,
          ...(name === "isSpotify" && !checked ? { spotifyLink: "" } : {}),
          ...(name === "isApple" && !checked ? { appleLink: "" } : {}),
        }));
        return;
      }

      if (["thumbnail", "homepageThumbnail", "websiteThumbnail"].includes(name) && files?.[0]) {
        const file = files[0];
        if (!file.type.startsWith("image/")) {
          toast.error("Only image files allowed");
          return;
        }
        try {
          if (name === "thumbnail") {
            await validateImageDimensions(file, 3000, 3000);
          } else if (name === "websiteThumbnail") {
            await validateWebsiteThumbnail(file);
          }
          setFormData((prev) => ({ ...prev, [name]: file }));
          const preview = URL.createObjectURL(file);
          if (name === "thumbnail") setThumbnailPreview(preview);
          else if (name === "homepageThumbnail") setHomepageThumbnailPreview(preview);
          else setWebsiteThumbnailPreview(preview);
        } catch (err) {
          toast.error(err);
          e.target.value = ""; // reset file input
          setFormData((prev) => ({ ...prev, [name]: null }));
          if (name === "thumbnail") setThumbnailPreview(null);
          else if (name === "homepageThumbnail") setHomepageThumbnailPreview(null);
          else setWebsiteThumbnailPreview(null);
        }
        return;
      }
      else if (name === "audio" && files?.[0]) {
        const file = files[0];

        if (!file.type.startsWith("audio/")) {
          toast.error("Choose an audio file for the audio field.");
          return;
        }

        setFormData((prev) => ({
          ...prev,
          audio: file,
          audioSize: file.size,
        }));

        setUploadingAudio(true);
        setAudioUploadProgress(0);
        toast.loading("Uploading audio...");

        try {
          const url = await uploadLargeFile(file, "audio");
          setUploadedAudioUrl(url);

          setFormData((prev) => ({
            ...prev,
            audioUrl: url,
          }));

          toast.dismiss();
          toast.success("Audio uploaded!");
        } catch (err) {
          toast.dismiss();
          if (err?.name === "AbortError" || err?.code === "ERR_CANCELED") {
            setUploadedAudioUrl(null);
            setFormData((prev) => ({ ...prev, audio: null, audioUrl: "", audioSize: 0 }));
            toast.success("Audio upload cancelled.");
          } else toast.error(episodeRequestError(err));
          console.error(err);
        } finally {
          setUploadingAudio(false);
        }
      } 
      else if (name === "video" && files?.[0]) {
    const file = files[0];

    if (!file.type.startsWith("video/")) {
      toast.error("Choose a video file for the video field.");
      return;
    }

    // Extract metadata before upload
    const tempVideo = document.createElement("video");
    tempVideo.preload = "metadata";

    tempVideo.onloadedmetadata = async () => {
      window.URL.revokeObjectURL(tempVideo.src);
      if (!Number.isFinite(tempVideo.duration)) {
        setUploadingVideo(false);
        toast.error("Unable to read this video file duration. Choose a supported video file.");
        return;
      }
      const durationInSec = Math.floor(tempVideo.duration);
      const durationInMinutes = Math.ceil(durationInSec / 60);
      const sizeInBytes = file.size;

      setFormData((prev) => ({
        ...prev,
        video: file,
        mimefield: file.type,
        duration: durationInMinutes,
        durationInSec: durationInSec,
        size: sizeInBytes,
      }));

      // Begin Chunk Upload
      setUploadingVideo(true);
      toast.loading("Uploading file...");
      try {
        const url = await uploadLargeFile(file);
        setUploadedFileUrl(url);

        setFormData((prev) => ({
          ...prev,
          videoUrl: url,
        }));

        toast.dismiss();
        toast.success("Upload complete!");
      } catch (err) {
        toast.dismiss();
        if (err?.name === "AbortError" || err?.code === "ERR_CANCELED") {
          setUploadedFileUrl(null);
          setFormData((prev) => ({ ...prev, video: null, videoUrl: "" }));
          toast.success("Video upload cancelled.");
        } else toast.error(episodeRequestError(err));
        console.error(err);
      }

      setUploadingVideo(false);
    };

    tempVideo.onerror = () => {
      URL.revokeObjectURL(tempVideo.src);
      setUploadingVideo(false);
      toast.error("Cannot read this media file. Reselect a supported audio or video file.");
    };
    tempVideo.src = URL.createObjectURL(file);
       }
      else {
      setFormData((prev) => ({
        ...prev,
        [name]: name === "description" ? value.slice(0, DESCRIPTION_LIMIT) : value,
      }));
    }
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];

    if (!file || !file.type.startsWith("image/")) {
      toast.error("Only image files are allowed");
      return;
    }

    try {
      await validateImageDimensions(file, 3000, 3000);
      setFormData((prev) => ({ ...prev, thumbnail: file }));
      setThumbnailPreview(URL.createObjectURL(file));
    } catch (err) {
      toast.error(err);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const uploadLargeFile = async (file, type = "video") => {
    const setBusy = type === "audio" ? setUploadingAudio : setUploadingVideo;
    const setProgress = type === "audio" ? setAudioUploadProgress : setUploadProgress;
    setBusy(true);
    setProgress(0);
    try {
      const controller = new AbortController();
      if (type === "audio") audioUploadController.current = controller;
      else videoUploadController.current = controller;
      return await uploadEpisodeMedia({ file, kind: type, api: Api, put: axios.put, onProgress: setProgress, signal: controller.signal });
    } catch (error) {
      setProgress(0);
      throw error;
    } finally {
      setBusy(false);
      if (type === "audio") audioUploadController.current = null;
      else videoUploadController.current = null;
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading || uploadingAudio || uploadingVideo) {
      toast.error("Wait for the current upload or save to finish.");
      return;
    }
    const requestedPublicationStatus = e.nativeEvent?.submitter?.value
      || formData.publicationStatus
      || "PUBLISHED";
    if (requestedPublicationStatus === "SCHEDULED" && (!formData.scheduledAt || new Date(formData.scheduledAt).getTime() <= Date.now())) {
      toast.error("Choose a future date and time to schedule this episode.");
      return;
    }
    setLoading(true);
    try {
      const main = new PodcastApi();
      const payload = new FormData();
      payload.append("title", formData.title);
      payload.append("slug", formData.slug);
      payload.append("topic", formData.topic);
      payload.append("description", (formData.description || "").slice(0, DESCRIPTION_LIMIT));
      payload.append("podcastId", id);
      payload.append("detail", formData?.details);
      payload.append("timestamps", formData.timestamps);
      payload.append("youtubeUrl", formData.youtubeUrl);
      payload.append("transcript", formData.transcript);
      payload.append("transcriptSyncOffsetMs", String(formData.transcriptSyncOffsetMs || 0));
      payload.append("topicsCovered", formData.topicsCovered);
      payload.append("reelLinks", formData.reelLinks);
      payload.append("hostSlugs", JSON.stringify(formData.hostSlugs));
      payload.append("guestHostSlugs", JSON.stringify(formData.guestHostSlugs));
      payload.append("seoTitle", formData.seoTitle);
      payload.append("seoDescription", formData.seoDescription);
      payload.append("primaryKeyword", formData.primaryKeyword);
      payload.append("secondaryKeywords", formData.secondaryKeywords);
      payload.append("isFeatured", String(formData.isFeatured));
      payload.append("relatedEpisodeUuids", JSON.stringify(formData.relatedEpisodeUuids));
      payload.append("homePageHeroPhone", String(formData.homePageHeroPhone));
      payload.append("publicationStatus", requestedPublicationStatus);
      payload.append("scheduledAt", formData.scheduledAt ? new Date(formData.scheduledAt).toISOString() : "");
      payload.append("heroPhones", JSON.stringify((formData.heroPhones || []).map(({ thumbnail, shortVideo, ...phone }) => phone)));
      (formData.heroPhones || []).forEach((phone, index) => {
        if (phone.thumbnail instanceof File) payload.append(`heroPhoneThumbnail_${index}`, phone.thumbnail);
        if (phone.shortVideo instanceof File) payload.append(`heroPhoneVideo_${index}`, phone.shortVideo);
      });
      if (formData.thumbnail instanceof File) { 
        payload.append("thumbnail", formData.thumbnail);
      }
      payload.append("sharedWebsiteArtwork", "true");
      if (formData.websiteThumbnail instanceof File) {
        payload.append("websiteThumbnail", formData.websiteThumbnail);
      }
      if (formData.isSpotify && formData.spotifyLink) {
        payload.append("spotifyLink", formData.spotifyLink);
      }

      if (formData.isApple && formData.appleLink) {
        payload.append("appleLink", formData.appleLink);
      }

      if (formData.audioUrl) {
        payload.append("audio", formData.audioUrl);
        if (formData.audioSize) payload.append("audioSize", formData.audioSize);
      }
      if (uploadedFileUrl) {
        payload.append("link", uploadedFileUrl);
      }
      payload.append("mimefield", formData.mimefield || "");
      payload.append("duration", formData.duration || 0);
      payload.append("durationInSec", formData.durationInSec || 0);
      payload.append("episodeNumber", formData.episodeNumber);
      payload.append("publishedDate", formData.publishedDate);
      payload.append("size", formData.size || 0);
      for (const value of payload.values()) {
        if (value instanceof File) await assertReadableFile(value);
      }
      const response = await main.EpisodeUpdate(id, payload);

      if (response?.data?.status) {
        toast.success(response.data.message);
        setFormData({
          title: "",
          description: "",
          topic: "",
          thumbnail: null,
          homepageThumbnail: null,
          websiteThumbnail: null,
          video: null,
        });
        setThumbnailPreview(null);
        setHomepageThumbnailPreview(null);
        setWebsiteThumbnailPreview(null);
        router.push(`/admin/podcast/${data?.podcast?.uuid}`);
      } else {
        toast.error(response.data.message);
      }
    } catch (error) {
      console.error("API error:", error);
      toast.error(episodeRequestError(error));
    } finally {
      setLoading(false);
    }
  };

  const fetchDetails = async (id) => {
    try {
      setFetchLoading(true);
      const main = new PodcastApi();
      const response = await main.AdminEpisodeByUUID(id);
      setData(response?.data?.data && typeof response.data.data === "object" ? response.data.data : null);
    //   console.log("response?.data?.data?.detail",response?.data?.data?.detail);
      // Updating the fields as required
      setFormData({
      title: response?.data?.data?.title || "",
      slug: response?.data?.data?.slug || "",
      topic: JSON.stringify(Array.isArray(response?.data?.data?.categories) && response.data.data.categories.length
        ? response.data.data.categories
        : (response?.data?.data?.topic ? [response.data.data.topic] : [])),
      description: (response?.data?.data?.description || "").slice(0, DESCRIPTION_LIMIT),
      thumbnail: response?.data?.data?.thumbnail || null,
      homepageThumbnail: response?.data?.data?.homepageThumbnail || null,
      websiteThumbnail: response?.data?.data?.websiteThumbnail || null,
      video: response?.data?.data?.link || null,
      audioUrl: response?.data?.data?.audio || "",
      audioSize: response?.data?.data?.audioSize || 0,
      details: response?.data?.data?.detail || null,
      timestamps: response?.data?.data?.timestamps || "",
      youtubeUrl: response?.data?.data?.youtubeUrl || "",
      transcript: response?.data?.data?.transcript || "",
      transcriptSyncOffsetMs: response?.data?.data?.transcriptSyncOffsetMs || 0,
      topicsCovered: (response?.data?.data?.topicsCovered || []).join("\n"),
      reelLinks: (response?.data?.data?.reelLinks || []).join("\n"),
      hostSlugs: Array.isArray(response?.data?.data?.hostSlugs) ? response.data.data.hostSlugs : [],
      guestHostSlugs: Array.isArray(response?.data?.data?.guestHostSlugs) ? response.data.data.guestHostSlugs : [],
      mimefield: response?.data?.data?.mimefield || "",
      duration: response?.data?.data?.duration || 0,
      durationInSec: response?.data?.data?.durationInSec || 0,
      episodeNumber: response?.data?.data?.episodeNumber || "",
      publishedDate: response?.data?.data?.createdAt ? new Date(response.data.data.createdAt).toISOString().slice(0, 10) : "",
      scheduledAt: response?.data?.data?.scheduledAt ? new Date(new Date(response.data.data.scheduledAt).getTime() - new Date(response.data.data.scheduledAt).getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : "",
      size: response?.data?.data?.size || 0,
      isSpotify: !!response?.data?.data?.spotifyLink,
      spotifyLink: response?.data?.data?.spotifyLink || "",
      isApple: !!response?.data?.data?.appleLink,
      appleLink: response?.data?.data?.appleLink || "",
      seoTitle: response?.data?.data?.seoTitle || "",
      seoDescription: (response?.data?.data?.seoDescription || "").slice(0, 200),
      primaryKeyword: response?.data?.data?.primaryKeyword || "",
      secondaryKeywords: response?.data?.data?.secondaryKeywords || "",
      isFeatured: Boolean(response?.data?.data?.isFeatured),
      relatedEpisodeUuids: Array.isArray(response?.data?.data?.relatedEpisodeUuids) ? response.data.data.relatedEpisodeUuids : [],
      homePageHeroPhone: Boolean(response?.data?.data?.heroPhones?.length),
      heroPhones: (response?.data?.data?.heroPhones || []).map((phone) => ({ ...phone, thumbnail: null, shortVideo: null, shortVideoUrl: phone.shortVideo || null, removeShortVideo: false })),
      publicationStatus: response?.data?.data?.publicationStatus || "PUBLISHED",
    });

    setThumbnailPreview(response?.data?.data?.thumbnail || null);
    setHomepageThumbnailPreview(response?.data?.data?.homepageThumbnail || null);
    setWebsiteThumbnailPreview(response?.data?.data?.websiteThumbnail || response?.data?.data?.homepageThumbnail || null);
    } catch (error) {
      console.log("error", error);
      setData(null);
      toast.error(error?.response?.data?.message || "Failed to load episode");
    } finally {
      setFetchLoading(false);
    }
  };

  useEffect(() => {
    if (id) {
      fetchDetails(id);
    }
  }, [id]);

  // console.log("formData", formData);

  return (
    <AdminLayout>
      {fetchLoading || !id ? (
        <PageLoader />
      ) : (
      <div className="max-w-5xl mx-auto">
        <div className="">
          <div className="flex flex-col gap-1 text-start">
            <h3 className="text-3xl font-bold heading">Edit Episode</h3>
            <p className="text-sm text-gray-400">
              Short summary in Description, full content in Details below.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="w-full text-white space-y-8 mx-auto mt-8">
            <div className="rounded-xl border border-gray-800 bg-[#111111] p-4 md:p-6 space-y-5">
              <h4 className="text-lg font-semibold">Basic Info</h4>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-1">
                  <label className="block text-sm font-medium">
                    Title <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="title"
                    className="w-full p-3 rounded-lg bg-[#1c1c1c] text-white border border-gray-700 focus:outline-none focus:ring-2 focus:ring-white"
                    value={formData.title}
                    onChange={handleChange}
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-sm font-medium">Slug <span className="text-gray-400">(optional)</span></label>
                  <input type="text" name="slug" maxLength={100} value={formData.slug} onChange={handleChange} placeholder="Leave blank to generate from the title" className="w-full rounded-lg border border-gray-700 bg-[#1c1c1c] p-3 text-white focus:outline-none focus:ring-2 focus:ring-white" />
                </div>

                <div className="space-y-1">
                  <label className="block text-sm font-medium">
                    Categories <span className="text-red-500">*</span>
                  </label>
                  <CategoryTagInput value={formData.topic} existingEpisodes={episodes} onChange={(topic) => setFormData((current) => ({ ...current, topic }))} />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                <div className="space-y-1"><label className="block text-sm font-medium">Episode number</label><input type="number" min="1" step="1" name="episodeNumber" value={formData.episodeNumber} onChange={handleChange} placeholder="24" className="w-full rounded-lg border border-gray-700 bg-[#1c1c1c] p-3 text-white" /></div>
                <div className="space-y-1"><label className="block text-sm font-medium">Publication date</label><input type="date" name="publishedDate" value={formData.publishedDate} onChange={handleChange} className="w-full p-3 rounded-lg bg-[#1c1c1c] text-white border border-gray-700" /></div>
                <div className="space-y-1"><label className="block text-sm font-medium">Schedule date and time</label><input type="datetime-local" name="scheduledAt" value={formData.scheduledAt} min={new Date(Date.now() + 60_000 - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16)} onChange={handleChange} className="w-full p-3 rounded-lg bg-[#1c1c1c] text-white border border-gray-700" /><p className="text-xs text-gray-400">Choose a new future time, then select {formData.publicationStatus === "SCHEDULED" ? "Update schedule" : "Schedule episode"}. Uses your local time.</p></div>
                <div className="space-y-1"><label className="block text-sm font-medium">Duration (minutes)</label><input type="number" min="0" step="1" value={formData.duration || ""} onChange={(event) => setFormData((current) => ({ ...current, duration: Number(event.target.value), durationInSec: Number(event.target.value) * 60 }))} className="w-full p-3 rounded-lg bg-[#1c1c1c] text-white border border-gray-700" /></div>
              </div>

              <div className="space-y-1">
                <label className="block text-sm font-medium">Description</label>
                <textarea
                  name="description"
                  rows="4"
                  maxLength={DESCRIPTION_LIMIT}
                  placeholder={`Short summary (max ${DESCRIPTION_LIMIT} characters). Full description Details me daalein.`}
                  className="w-full p-3 rounded-lg bg-[#1c1c1c] text-white border border-gray-700 focus:outline-none focus:ring-2 focus:ring-white resize-none"
                  value={formData.description}
                  onChange={handleChange}
                />
                <div className="flex items-center justify-between text-xs text-gray-400">
                  <span>Max {DESCRIPTION_LIMIT} characters</span>
                  <span className={formData.description.length >= DESCRIPTION_LIMIT ? "text-yellow-400" : ""}>
                    {formData.description.length}/{DESCRIPTION_LIMIT}
                  </span>
                </div>
              </div>
            </div>

            <SeoFields formData={formData} onChange={handleChange} />

            <HostSelector hosts={hosts} selected={formData.hostSlugs} onChange={(hostSlugs) => setFormData((current) => ({ ...current, hostSlugs }))} guestSelected={formData.guestHostSlugs} onGuestChange={(guestHostSlugs) => setFormData((current) => ({ ...current, guestHostSlugs }))} />
            <EpisodeRelationsFields formData={formData} episodes={episodes} currentUuid={id} onChange={setFormData} />
            <EpisodeHeroPhoneFields formData={formData} onChange={setFormData} />

            <div className="rounded-xl border border-gray-800 bg-[#111111] p-4 md:p-6 space-y-5">
              <h4 className="text-lg font-semibold">Media</h4>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <label className="block text-sm font-medium">
                    RSS episode artwork <span className="text-red-500">*</span>
                  </label>
                  <p className="text-xs text-gray-400">
                    Required size: 3000 × 3000 px (square). This image is sent to podcast apps through the RSS feed.
                  </p>
                  <div
                    onDrop={handleDrop}
                    onDragOver={handleDragOver}
                    className="relative w-full h-[320px] bg-[#1c1c1c] border-2 border-dashed border-gray-600 rounded-xl flex items-center justify-center text-gray-400 cursor-pointer hover:border-white transition"
                  >
                    {thumbnailPreview ? (
                      <img
                        src={thumbnailPreview}
                        alt="Preview"
                        className="h-full object-contain rounded"
                      />
                    ) : (
                      <p className="text-center text-sm">
                        Drag & drop or click to upload
                      </p>
                    )}
                    <input
                      type="file" disabled={loading}
                      name="thumbnail"
                      accept="image/*"
                      onChange={handleChange}
                      className="absolute inset-0 opacity-0 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="space-y-2 lg:col-span-2">
                  <label className="block text-sm font-medium">Website card thumbnail & homepage hero image <span className="text-gray-400">(optional)</span></label>
                  <p className="text-xs text-gray-400">Used for both episode cards and the homepage hero. Recommended: 1600 × 900 px; any 16:9 image at least 1280 × 720 px is accepted. RSS artwork is the fallback.</p>
                  <div className="relative aspect-video w-full cursor-pointer overflow-hidden rounded-xl border-2 border-dashed border-gray-600 bg-[#1c1c1c] text-gray-400 transition hover:border-white lg:max-w-[calc(50%-0.625rem)]">
                    {websiteThumbnailPreview ? (
                      <img src={websiteThumbnailPreview} alt="Website card thumbnail preview" className="h-full w-full rounded object-cover" />
                    ) : (
                      <p className="absolute inset-0 grid place-items-center px-4 text-center text-sm">Click to upload the card and homepage hero image</p>
                    )}
                    <input type="file" disabled={loading} name="websiteThumbnail" accept="image/*" onChange={handleChange} className="absolute inset-0 cursor-pointer opacity-0" />
                  </div>
                </div>

                <div className="space-y-5">
                  <div className="space-y-2">
                    <label className="block text-sm font-medium">
                      Episode File <span className="text-red-500">*</span>
                    </label>
                    <p className="text-xs text-gray-400">
                      Upload a video file here. Upload audio in the separate audio field.
                    </p>
                    <input
                      type="file" disabled={loading}
                      name="video"
                      accept="video/*"
                      onChange={handleChange}
                      className="w-full h-fit text-sm text-gray-400 file:bg-white file:text-black file:rounded-lg file:px-4 file:py-2 border border-gray-700 bg-[#1c1c1c]"
                    />
                    {uploadingVideo && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-gray-400">
                          <span>Uploading...</span>
                          <span>{uploadProgress}%</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-gray-700"><div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 transition-[width] duration-300 ease-out" style={{ width: `${uploadProgress}%` }} /></div>
                        <button type="button" onClick={() => videoUploadController.current?.abort()} className="rounded-lg border border-red-400 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-950/40">Cancel video upload</button>
                      </div>
                    )}
                    {uploadedFileUrl && (
                      <div className="text-green-400 text-sm">File uploaded ✔</div>
                    )}
                    {typeof formData.video === "string" && (
                      <video controls className="mt-2 w-full max-h-96 rounded-lg">
                        <source src={data?.link} type="video/mp4" />
                        Your browser does not support the video tag.
                      </video>
                    )}
                  </div>

                </div>
              </div>
                  <div className="mt-4 space-y-3">
                    <label className="block text-sm font-medium">Audio</label>
                    <p className="text-xs text-gray-400">
                      Optional separate audio (if needed)
                    </p>
                    <input
                      type="file" disabled={loading}
                      name="audio"
                      accept="audio/*"
                      onChange={handleChange}
                      className="w-full text-sm text-gray-400 file:bg-white file:text-black file:rounded-lg file:px-4 file:py-2 border border-gray-700 bg-[#1c1c1c]"
                    />

                    {uploadingAudio && (
                    <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-gray-400">
                          <span>Uploading...</span>
                          <span>{audioUploadProgress}%</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-gray-700"><div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 transition-[width] duration-300 ease-out" style={{ width: `${audioUploadProgress}%` }} /></div>
                        <button type="button" onClick={() => audioUploadController.current?.abort()} className="rounded-lg border border-red-400 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-950/40">Cancel audio upload</button>
                      </div>
                    )}

                    {uploadedAudioUrl && (
                      <div className="text-green-400 text-sm">
                        Audio uploaded ✔
                      </div>
                    )}

                    {uploadedAudioUrl && (
                      <audio controls className="mt-2 w-full">
                        <source src={uploadedAudioUrl} />
                        Your browser does not support the audio tag.
                      </audio>
                    )}
                    {typeof formData.audioUrl === "string" && (
                      <audio controls className="mt-2 w-full">
                        <source src={formData.audioUrl} type="audio/mpeg" />
                        Your browser does not support the audio element.
                      </audio>
                    )}
                  </div>
            </div>

            <div className="rounded-xl border border-gray-800 bg-[#111111] p-4 md:p-6 space-y-5">
              <h4 className="text-lg font-semibold">Full Content</h4>

              <div className="space-y-2">
                <label className="block text-sm font-medium">
                  Details
                </label>
                <RichTextEditor
                  label="details"
                  desc={formData?.details}
                  handleBioChange={(val) => handleQuillChange('details', val)}
                />
              </div>

            </div>

            <EpisodeContentFields
              formData={formData}
              onChange={handleChange}
              onTranscriptChange={(value) => setFormData((prev) => ({ ...prev, transcript: value }))}
              transcription={{ status: data?.transcriptStatus, error: data?.transcriptError, generatedAt: data?.transcriptGeneratedAt, progress: data?.transcriptProgress, note: data?.transcriptProgressNote }}
              onRegenerate={handleRegenerateTranscript}
              regenerating={regeneratingTranscript}
            />

            <div className="rounded-xl border border-gray-800 bg-[#111111] p-4 md:p-6 space-y-5">
              <h4 className="text-lg font-semibold">Platforms</h4>

          {/* Spotify */}
          <div className="flex items-center gap-4">
            <input
              type="checkbox"
              name="isSpotify"
              checked={formData.isSpotify}
              onChange={handleChange}
              className="w-4 h-4"
            />
            <span>Available on Spotify</span>

            {formData.isSpotify && (
              <input
                type="url"
                name="spotifyLink"
                placeholder="Enter Spotify link"
                value={formData.spotifyLink}
                onChange={handleChange}
                className="flex-1 p-2 rounded-lg bg-[#1c1c1c] border border-gray-700 text-white"
              />
            )}
          </div>

          {/* Apple Music */}
          <div className="flex items-center gap-4">
            <input
              type="checkbox"
              name="isApple"
              checked={formData.isApple}
              onChange={handleChange}
              className="w-4 h-4"
            />
            <span>Available on Apple Music</span>

            {formData.isApple && (
              <input
                type="url"
                name="appleLink"
                placeholder="Enter Apple Music link"
                value={formData.appleLink}
                onChange={handleChange}
                className="flex-1 p-2 rounded-lg bg-[#1c1c1c] border border-gray-700 text-white"
              />
            )}
          </div>
        </div>


        {/* Submit */}
        <div className="mt-16 rounded-xl border border-gray-800 bg-[#111111] p-4 md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-white">Publication</p>
              <p className="mt-1 text-xs leading-5 text-gray-400">
                {formData.publicationStatus === "DRAFT"
                  ? "This draft is private. Publish it when all required content is ready."
                  : formData.publicationStatus === "SCHEDULED"
                    ? `This episode is private until ${formData.scheduledAt ? new Date(formData.scheduledAt).toLocaleString() : "its scheduled time"}.`
                    : "This episode is live on the website and available to public feeds."}
              </p>
            </div>
            <span className={`rounded-full px-3 py-1 text-xs font-bold !text-white ${formData.publicationStatus === "DRAFT" ? "bg-amber-600" : formData.publicationStatus === "SCHEDULED" ? "bg-violet-700" : "bg-emerald-600"}`}>
              {formData.publicationStatus === "DRAFT" ? "Draft" : formData.publicationStatus === "SCHEDULED" ? "Scheduled" : "Published"}
            </span>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <button
            type="submit"
              name="publicationStatus"
              value={formData.publicationStatus || "PUBLISHED"}
              formNoValidate={formData.publicationStatus === "DRAFT"}
            disabled={loading}
              className="button-bg rounded-lg px-5 py-3 font-semibold !text-white transition disabled:cursor-not-allowed disabled:opacity-60"
          >
              {loading ? "Saving..." : formData.publicationStatus === "DRAFT" ? "Save draft changes" : "Save changes"}
          </button>
            <button
              type="submit"
              name="publicationStatus"
              value={formData.publicationStatus === "DRAFT" || formData.publicationStatus === "SCHEDULED" ? "PUBLISHED" : "DRAFT"}
              formNoValidate={formData.publicationStatus !== "DRAFT"}
              disabled={loading}
              className="rounded-lg border border-[#9747FF] bg-transparent px-5 py-3 font-semibold !text-black transition hover:!text-black  disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading
                ? "Updating..."
                : formData.publicationStatus === "DRAFT"
                  ? "Publish episode"
                  : formData.publicationStatus === "SCHEDULED"
                    ? "Publish now"
                    : "Move to draft"}
            </button>
            <button type="submit" name="publicationStatus" value="SCHEDULED" disabled={loading} className="rounded-lg border border-violet-400 bg-violet-950/30 px-5 py-3 font-semibold text-violet-200 transition hover:bg-violet-900/40 disabled:cursor-not-allowed disabled:opacity-60">{loading ? "Saving..." : formData.publicationStatus === "SCHEDULED" ? "Update schedule" : "Schedule episode"}</button>
          </div>
        </div>
          </form>
        </div>
      </div>
      )}
    </AdminLayout>
  );
}
