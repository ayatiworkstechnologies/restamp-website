'use client';

import { LEASE_AMOUNT_LABEL } from '@/lib/leasePricing';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  Lock,
  MapPin,
  Minus,
  Pencil,
  Plus,
  Save,
  ShieldCheck,
  Star,
  Trash2,
  UploadCloud,
  Users,
  X,
} from 'lucide-react';
import {
  formatPostedByBadge,
  POSTED_AS_OPTIONS,
  type PostedAs,
} from '@/lib/propertyClassification';
import { fetchMe } from '@/lib/api/auth';
import { errorMessage, isApiError } from '@/lib/api/client';
import { getOwnerListing } from '@/lib/api/owner';
import { syncOwnerSubscription } from '@/lib/ownerPlan';
import {
  autocompleteIndianDistricts,
  autocompleteIndianStates,
  createSessionToken,
  fetchIndianStates,
  resolveGoogleDistrictChoice,
  toPlacesError,
  type IndianStateOption,
  type PlaceDistrictSuggestion,
  type PlaceStateSuggestion,
} from '@/lib/api/places';
import { toast } from '@/lib/notify';
import {
  ADD_PROPERTY_STEPS,
  AVAILABILITY_STATUS_OPTIONS,
  AVAILABLE_FROM_MODAL_OPTIONS,
  AVAILABLE_FROM_QUICK_CHIPS,
  AGREEMENT_DURATIONS,
  BALCONIES_OPTIONS,
  BATHROOMS_OPTIONS,
  BEDROOMS_OPTIONS,
  BHK_OPTIONS,
  CATEGORIES,
  COMMERCIAL_TYPES,
  EXTRA_AMENITIES,
  EXTRA_PROPERTY_FEATURES,
  FURNISHING_OPTIONS,
  INITIAL_AMENITIES,
  INITIAL_PROPERTY_FEATURES,
  LOCK_IN_OPTIONS,
  LOOKING_TO_OPTIONS,
  MAINTENANCE_FREQUENCY_OPTIONS,
  MAX_PHOTOS,
  OPEN_SIDES_OPTIONS,
  OTHER_ROOMS_OPTIONS,
  MAX_PARKING_SLOTS,
  OVERLOOKING_OPTIONS,
  OWNERSHIP_OPTIONS,
  PHOTO_CATEGORIES,
  POWER_BACKUP_OPTIONS,
  PROPERTY_AGE_OPTIONS,
  PROPERTY_FACING_OPTIONS,
  RESIDENTIAL_TYPES,
  TENANT_PREFERENCES,
  createClientUploadId,
  createEmptyAddPropertyForm,
  filterStates,
  formatPropertyTitle,
  getStepFullLabel,
  isCompleteLocation,
  isLandType,
  isRentalLookingTo,
  LEASE_DURATIONS,
  isValidIndianPincode,
  orderPhotosWithCoverFirst,
  selectDistrictCascade,
  selectStateCascade,
  toEditForm,
  validateAddPropertyStep,
  validateAllAddPropertySteps,
  validatePhotoFileSignature,
  visibleSuggestions,
  type AddPropertyErrors,
  type AddPropertyPhotoItem,
  type MobileAddPropertyForm,
  type PhotoCategoryOption,
  type PropertyLocationData,
} from '@/lib/ownerAddPropertyCore';
import {
  discardWizardDraft,
  loadLatestMobileDraft,
  loadMobileDraft,
  saveMobileWizardDraft,
  type ResumableMobileDraft,
} from '@/lib/ownerDrafts';
import { submitMobileWizardListing, type PublishProgress } from '@/lib/ownerPublish';
import { compressPhotoForUpload } from '@/lib/photoCompression';
import { LocationPickerModal } from './LocationPickerModal';
import { PropertyLocationMap } from './PropertyLocationMap';

export interface PostPropertyWizardProps {
  doneHref?: string;
  doneLabel?: string;
  editListingId?: number | null;
  initialStep?: number | null;
  initialPurpose?: string;
  initialCategory?: 'Residential' | 'Commercial';
  initialPropertyType?: string;
  initialFormPatch?: Partial<MobileAddPropertyForm>;
  /** Resume this specific server draft (My Properties "Continue Listing"). */
  resumeDraftId?: number | null;
}

const PURPOSE_TO_LOOKING_TO: Record<string, MobileAddPropertyForm['lookingTo']> = {
  Sell: 'New',
  New: 'New',
  Rent: 'Rent',
  Resale: 'Resale',
  Lease: 'Lease',
};

const SEED_PROPERTY_TYPE_MAP: Record<string, string> = {
  Villa: 'Home / Villa',
  House: 'Home / Villa',
  'Independent House / Villa': 'Home / Villa',
  'Plot / Land': 'Plot',
  'Agricultural Land': 'Land',
  Commercial: 'Office',
};

const inputCls = (hasErr?: boolean) =>
  `w-full h-11 rounded-xl border px-3.5 text-sm text-slate-900 placeholder:text-slate-400 bg-white focus:outline-none focus:ring-2 transition ${
    hasErr
      ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100'
      : 'border-slate-300 focus:border-[#087ed9] focus:ring-sky-100'
  }`;

const chipCls = (selected: boolean) =>
  `inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-medium transition cursor-pointer ${
    selected
      ? 'border-[#087ed9] bg-sky-50 text-[#087ed9] shadow-xs'
      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
  }`;

function formatRupeesHint(val: string): string | null {
  const n = Number(val);
  if (!val.trim() || !Number.isFinite(n) || n <= 0) return null;
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)} Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)} Lakhs`;
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

function sanitizeDecimalInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  return parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : cleaned;
}

export function PostPropertyWizard({
  doneHref = '/owner/dashboard/properties',
  doneLabel = 'View my properties',
  editListingId = null,
  initialStep = null,
  initialPurpose,
  initialCategory,
  initialPropertyType,
  initialFormPatch,
  resumeDraftId = null,
}: PostPropertyWizardProps) {
  const router = useRouter();
  const isEditing = Boolean(editListingId && editListingId > 0);

  const [currentStep, setCurrentStep] = useState<number>(() =>
    initialStep && initialStep >= 1 && initialStep <= 7 ? initialStep : 1,
  );
  const [form, setForm] = useState<MobileAddPropertyForm>(() => {
    const base = createEmptyAddPropertyForm();
    if (initialPurpose && PURPOSE_TO_LOOKING_TO[initialPurpose]) {
      base.lookingTo = PURPOSE_TO_LOOKING_TO[initialPurpose];
    }
    if (initialCategory) {
      base.category = initialCategory;
    }
    if (initialPropertyType) {
      const normalized = SEED_PROPERTY_TYPE_MAP[initialPropertyType] || initialPropertyType;
      const list =
        base.category === 'Commercial'
          ? (COMMERCIAL_TYPES as readonly string[])
          : (RESIDENTIAL_TYPES as readonly string[]);
      if (list.includes(normalized)) {
        base.propertyType = normalized;
      }
    }
    return {
      ...base,
      ...(initialFormPatch || {}),
    };
  });
  const [errors, setErrors] = useState<AddPropertyErrors>({});
  const [dirty, setDirty] = useState(false);

  // Edit hydration metadata
  const [loadingEdit, setLoadingEdit] = useState<boolean>(isEditing);
  const [editLoadError, setEditLoadError] = useState<string | null>(null);
  const [verificationStatus, setVerificationStatus] = useState<string>('');
  const [wasPhotoUploadPending, setWasPhotoUploadPending] = useState(false);
  const [removedRemotePhotoIds, setRemovedRemotePhotoIds] = useState<number[]>([]);

  // Draft state
  const [draftId, setDraftId] = useState<number | null>(null);
  const [resumableDraft, setResumableDraft] = useState<ResumableMobileDraft | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [savedDraftBadge, setSavedDraftBadge] = useState(false);

  // Review gallery index
  const [reviewPhotoIdx, setReviewPhotoIdx] = useState(0);

  // Modals
  const [showExitModal, setShowExitModal] = useState(false);
  const [showQuotaModal, setShowQuotaModal] = useState(false);
  const [showEditStepModal, setShowEditStepModal] = useState(false);
  const [showAvailableFromModal, setShowAvailableFromModal] = useState(false);
  const [showLocationPickerModal, setShowLocationPickerModal] = useState(false);
  const [showPhotoCategoryModal, setShowPhotoCategoryModal] = useState(false);

  // Expandable lists on Step 6
  const [showAllFeatures, setShowAllFeatures] = useState(false);
  const [showAllAmenities, setShowAllAmenities] = useState(false);

  // Location cascade autocomplete state
  const [indianStates, setIndianStates] = useState<IndianStateOption[]>([]);
  const [stateInputFocused, setStateInputFocused] = useState(false);
  const [remoteStates, setRemoteStates] = useState<PlaceStateSuggestion[]>([]);
  const [districtInputFocused, setDistrictInputFocused] = useState(false);
  const [districtSuggestions, setDistrictSuggestions] = useState<PlaceDistrictSuggestion[]>([]);
  const [districtSearching, setDistrictSearching] = useState(false);
  // Outcome of the last finished district lookup (for the empty / error rows).
  const [districtLookup, setDistrictLookup] = useState<'idle' | 'done' | 'error'>('idle');
  const [locationBusy, setLocationBusy] = useState(false);

  const stateTokenRef = useRef(createSessionToken());
  const districtTokenRef = useRef(createSessionToken());
  const districtInputRef = useRef<HTMLInputElement | null>(null);
  const districtBlurTimerRef = useRef<number | null>(null);

  // Photos & files state
  const [selectedPhotoCategory, setSelectedPhotoCategory] = useState<PhotoCategoryOption>('Living Room');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fileByPhotoIdRef = useRef<Map<string, File>>(new Map());
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const bannerObjectUrlsRef = useRef<Set<string>>(new Set());

  const trackObjectUrl = (blob: Blob): string => {
    const url = URL.createObjectURL(blob);
    objectUrlsRef.current.add(url);
    return url;
  };

  const revokeTrackedUrl = (url: string | undefined) => {
    if (url && objectUrlsRef.current.has(url)) {
      URL.revokeObjectURL(url);
      objectUrlsRef.current.delete(url);
    }
  };

  const revokeBannerUrls = () => {
    for (const u of bannerObjectUrlsRef.current) {
      URL.revokeObjectURL(u);
    }
    bannerObjectUrlsRef.current.clear();
  };

  useEffect(() => {
    const urls = objectUrlsRef.current;
    const bannerUrls = bannerObjectUrlsRef.current;
    return () => {
      for (const u of urls) {
        URL.revokeObjectURL(u);
      }
      urls.clear();
      for (const u of bannerUrls) {
        URL.revokeObjectURL(u);
      }
      bannerUrls.clear();
    };
  }, []);

  // Publish progress & completion
  const publishProgressRef = useRef<PublishProgress>({
    listingId: null,
    uploadedKeys: [],
    uploadedPhotoIds: [],
    uploadedMediaByKey: {},
    replacedRemoteIds: [],
  });
  const [submitting, setSubmitting] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState<string | null>(null);
  const [failedPhotoCount, setFailedPhotoCount] = useState(0);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [completedResult, setCompletedResult] = useState<{ listingId: number; verificationStatus?: string } | null>(
    null,
  );

  // Keep Step 2 Indian states list loaded
  useEffect(() => {
    let active = true;
    fetchIndianStates()
      .then((list) => {
        if (active) setIndianStates(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Load existing listing in Edit Mode, OR check backend Draft & prefill contact details in Create Mode
  useEffect(() => {
    let active = true;

    if (editListingId && editListingId > 0) {
      setLoadingEdit(true);
      setEditLoadError(null);
      getOwnerListing(editListingId)
        .then((detail) => {
          if (!active) return;
          setForm(toEditForm(detail));
          setVerificationStatus(detail.verification_status || '');
          setWasPhotoUploadPending(Boolean(detail.photo_upload_pending));
          if (initialStep && initialStep >= 1 && initialStep <= 7) {
            setCurrentStep(initialStep);
          }
        })
        .catch((err) => {
          if (!active) return;
          setEditLoadError(errorMessage(err, 'Could not load this property for editing.'));
        })
        .finally(() => {
          if (active) setLoadingEdit(false);
        });
      return () => {
        active = false;
      };
    }

    // Prefill phone & email from owner profile without marking form dirty
    fetchMe()
      .then((me) => {
        if (!active) return;
        setForm((prev) => ({
          ...prev,
          contactPhone: prev.contactPhone || (me.phone || '').trim(),
          contactEmail: prev.contactEmail || (me.email || '').trim(),
        }));
      })
      .catch(() => {});

    if (resumeDraftId) {
      // Opened from a specific draft card: load exactly that draft and resume it
      // (same draftId, so saving updates it instead of creating a duplicate).
      loadMobileDraft(resumeDraftId)
        .then((draft) => {
          if (!active) return;
          draft.restoredFiles.forEach((file, id) => {
            fileByPhotoIdRef.current.set(id, file);
          });
          for (const p of draft.form.photos) {
            if (p.previewUrl.startsWith('blob:')) objectUrlsRef.current.add(p.previewUrl);
          }
          setForm(draft.form);
          setDraftId(draft.draftId);
          setCurrentStep(draft.step || 1);
          setDirty(false);
          if (draft.missingPhotos > 0) {
            toast.info(
              `${draft.missingPhotos} photo${draft.missingPhotos > 1 ? 's were' : ' was'} added on another browser/device and will need to be re-attached before publishing.`,
            );
          }
        })
        .catch((err) => {
          if (active) toast.error(errorMessage(err, 'Could not load this draft.'));
        });
    } else {
      loadLatestMobileDraft()
        .then((draft) => {
          if (!active) {
            if (draft) {
              for (const p of draft.form.photos) {
                if (p.previewUrl.startsWith('blob:')) URL.revokeObjectURL(p.previewUrl);
              }
            }
            return;
          }
          revokeBannerUrls();
          if (draft) {
            for (const p of draft.form.photos) {
              if (p.previewUrl.startsWith('blob:')) bannerObjectUrlsRef.current.add(p.previewUrl);
            }
            setResumableDraft(draft);
          }
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [editListingId, initialStep, resumeDraftId]);

  // Remote state autocomplete fallback when typing in State box (matches mobile >= 1 char)
  useEffect(() => {
    if (!stateInputFocused) return;
    const q = form.location.state.trim();
    if (q.length < 1) {
      setRemoteStates([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const items = await autocompleteIndianStates(q, stateTokenRef.current);
        if (active) setRemoteStates(items);
      } catch {
        if (active) setRemoteStates([]);
      }
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [form.location.state, stateInputFocused]);

  // District autocomplete gated on State
  useEffect(() => {
    if (!districtInputFocused || !form.location.state.trim()) {
      setDistrictSearching(false);
      return;
    }
    const q = form.location.district.trim();
    if (!q) {
      setDistrictSuggestions([]);
      setDistrictLookup('idle');
      setDistrictSearching(false);
      return;
    }
    let active = true;
    setDistrictSearching(true);
    setDistrictLookup('idle');
    const timer = window.setTimeout(async () => {
      try {
        const items = await autocompleteIndianDistricts(form.location.state, q, districtTokenRef.current);
        if (active) {
          setDistrictSuggestions(items);
          setDistrictLookup('done');
        }
      } catch {
        if (active) {
          setDistrictSuggestions([]);
          setDistrictLookup('error');
        }
      } finally {
        if (active) setDistrictSearching(false);
      }
    }, 250);
    return () => {
      // A superseded lookup must not leave the spinner (and the empty row) stuck.
      active = false;
      window.clearTimeout(timer);
      setDistrictSearching(false);
    };
  }, [form.location.district, form.location.state, districtInputFocused]);

  const localStateMatches = useMemo(
    () => visibleSuggestions(filterStates(indianStates, form.location.state), form.location.state, (s) => s.name),
    [indianStates, form.location.state],
  );

  // Clamp review gallery index when photo count changes
  useEffect(() => {
    if (reviewPhotoIdx >= form.photos.length && form.photos.length > 0) {
      setReviewPhotoIdx(0);
    }
  }, [form.photos.length, reviewPhotoIdx]);

  const patchForm = (updater: (prev: MobileAddPropertyForm) => MobileAddPropertyForm) => {
    setForm((prev) => updater(prev));
    setDirty(true);
    setSavedDraftBadge(false);
  };

  const patchLocation = (updater: (prev: PropertyLocationData) => PropertyLocationData) => {
    patchForm((prev) => ({ ...prev, location: updater(prev.location) }));
  };

  const clearError = (key: string) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSelectLookingTo = (opt: MobileAddPropertyForm['lookingTo']) => {
    patchForm((prev) => ({
      ...prev,
      lookingTo: opt,
      ...(opt === 'New' || opt === 'Resale'
        ? { tenantPref: '', lockInPeriod: '', agreementDuration: '' }
        : {}),
    }));
  };

  const handleSelectCategory = (cat: MobileAddPropertyForm['category']) => {
    const validList =
      cat === 'Commercial' ? (COMMERCIAL_TYPES as readonly string[]) : (RESIDENTIAL_TYPES as readonly string[]);
    patchForm((prev) => {
      const keepType = validList.includes(prev.propertyType);
      return {
        ...prev,
        category: cat,
        propertyType: keepType ? prev.propertyType : '',
        bhk: cat === 'Commercial' ? '' : prev.bhk,
      };
    });
    clearError('propertyType');
    clearError('bhk');
  };

  const handleSelectPropertyType = (ptype: string) => {
    const land = isLandType(ptype);
    patchForm((prev) => ({
      ...prev,
      propertyType: ptype,
      ...(land
        ? {
            bhk: '',
            bedrooms: '',
            bathrooms: '',
            balconies: '',
            otherRooms: [],
            totalFloors: '',
            floorOn: '',
            duplex: '',
            furnishing: '',
          }
        : {}),
    }));
    clearError('propertyType');
    if (land) clearError('bhk');
  };

  const handlePickDistrictSuggestion = async (s: PlaceDistrictSuggestion) => {
    setDistrictInputFocused(false);
    setDistrictSuggestions([]);
    setLocationBusy(true);
    clearError('district');
    try {
      const resolved = await resolveGoogleDistrictChoice(
        s,
        districtTokenRef.current,
        form.location.state.trim() || undefined,
      );
      districtTokenRef.current = createSessionToken();
      patchLocation((prev) => {
        const next = selectDistrictCascade(prev, resolved.district, resolved.city);
        return {
          ...next,
          state: resolved.state || next.state,
          stateCode: resolved.stateCode || next.stateCode,
        };
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : toPlacesError(err));
      patchLocation((prev) => selectDistrictCascade(prev, s.district, s.city || s.district));
    } finally {
      setLocationBusy(false);
    }
  };

  const handlePhotosPicked = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;

    const remainingSlots = MAX_PHOTOS - form.photos.length;
    if (remainingSlots <= 0) {
      toast.error(`Maximum ${MAX_PHOTOS} photos allowed.`);
      return;
    }

    const slice = files.slice(0, remainingSlots);
    const added: AddPropertyPhotoItem[] = [];
    for (const rawFile of slice) {
      let compressed;
      try {
        compressed = await compressPhotoForUpload(rawFile);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : `${rawFile.name}: Could not process image.`);
        continue;
      }
      const fileErr = await validatePhotoFileSignature(compressed.file);
      if (fileErr) {
        toast.error(fileErr);
        continue;
      }
      const id = createClientUploadId();
      fileByPhotoIdRef.current.set(id, compressed.file);
      const previewUrl = trackObjectUrl(compressed.blob);
      added.push({
        id,
        clientUploadId: id,
        category: selectedPhotoCategory,
        previewUrl,
        isCover: form.photos.length === 0 && added.length === 0,
        filename: compressed.filename,
        mimeType: compressed.mimeType,
        fileSize: compressed.finalBytes,
        createdAt: Date.now(),
      });
    }

    if (added.length > 0) {
      patchForm((prev) => ({
        ...prev,
        photos: orderPhotosWithCoverFirst([...prev.photos, ...added]),
      }));
      clearError('photos');
    }
    if (files.length > remainingSlots) {
      toast.error(`Only ${MAX_PHOTOS} photos allowed. Extra files were skipped.`);
    }
  };

  const handleSetCoverPhoto = (id: string) => {
    patchForm((prev) => ({
      ...prev,
      photos: orderPhotosWithCoverFirst(prev.photos.map((p) => ({ ...p, isCover: p.id === id }))),
    }));
  };

  const handleMovePhoto = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= form.photos.length) return;
    // Matches mobile: reorder positions cleanly without silently overriding the Cover flag
    patchForm((prev) => {
      const next = [...prev.photos];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return {
        ...prev,
        photos: next,
      };
    });
  };

  const handleRemovePhoto = (photo: AddPropertyPhotoItem) => {
    fileByPhotoIdRef.current.delete(photo.id);
    revokeTrackedUrl(photo.previewUrl);
    if (photo.uploadedPhotoId) {
      setRemovedRemotePhotoIds((prev) =>
        prev.includes(photo.uploadedPhotoId as number) ? prev : [...prev, photo.uploadedPhotoId as number],
      );
    }
    patchForm((prev) => ({
      ...prev,
      photos: orderPhotosWithCoverFirst(prev.photos.filter((p) => p.id !== photo.id)),
    }));
    if (failedPhotoCount > 0) {
      setFailedPhotoCount((c) => Math.max(0, c - 1));
    }
  };

  const handleChangePhotoCategory = (id: string, category: PhotoCategoryOption) => {
    patchForm((prev) => ({
      ...prev,
      photos: prev.photos.map((p) => (p.id === id ? { ...p, category } : p)),
    }));
  };

  const handleSaveDraft = async (): Promise<boolean> => {
    if (isEditing) return true;
    setSavingDraft(true);
    try {
      const saved = await saveMobileWizardDraft(form, currentStep, draftId, {
        fileByPhotoId: fileByPhotoIdRef.current,
      });
      setDraftId(saved.draftId);
      if (!saved.photosKeptLocally) {
        toast.error(
          saved.photoStorageError ||
            'Could not save draft photos in browser storage. Please remove some photos and try again.',
        );
        return false;
      }
      setDirty(false);
      setSavedDraftBadge(true);
      toast.success('Draft saved');
      return true;
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save draft. Please try again.'));
      return false;
    } finally {
      setSavingDraft(false);
    }
  };

  const handleResumeDraft = () => {
    if (!resumableDraft) return;
    resumableDraft.restoredFiles.forEach((file, id) => {
      fileByPhotoIdRef.current.set(id, file);
    });
    for (const p of resumableDraft.form.photos) {
      if (p.previewUrl.startsWith('blob:')) {
        objectUrlsRef.current.add(p.previewUrl);
        bannerObjectUrlsRef.current.delete(p.previewUrl);
      }
    }
    revokeBannerUrls();
    setForm(resumableDraft.form);
    setDraftId(resumableDraft.draftId);
    setCurrentStep(resumableDraft.step || 1);
    setDirty(false);
    if (resumableDraft.missingPhotos > 0) {
      toast.info(
        `${resumableDraft.missingPhotos} photo${resumableDraft.missingPhotos > 1 ? 's were' : ' was'} added on another browser/device and will need to be re-attached before publishing.`,
      );
    }
    setResumableDraft(null);
  };

  const handleDiscardSavedDraft = async () => {
    if (!resumableDraft) return;
    try {
      await discardWizardDraft(resumableDraft.draftId);
      revokeBannerUrls();
      setResumableDraft(null);
      setDraftId(null);
      toast.success('Draft discarded');
    } catch (err) {
      toast.error(errorMessage(err, 'Could not discard draft.'));
    }
  };

  const handleHeaderBack = () => {
    if (dirty) {
      setShowExitModal(true);
      return;
    }
    router.push(doneHref);
  };

  const handleStepNext = () => {
    const stepErrors = validateAddPropertyStep(currentStep, form, {
      isEditing,
      indianStates,
    });
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      const firstMsg = Object.values(stepErrors)[0];
      if (firstMsg) toast.error(firstMsg);
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setErrors({});
    setCurrentStep((s) => Math.min(7, s + 1));
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStepBack = () => {
    setErrors({});
    if (currentStep > 1) {
      setCurrentStep((s) => s - 1);
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      handleHeaderBack();
    }
  };

  const handlePublishOrUpdate = async () => {
    // Check Review inline Pincode FIRST before jumping away from Step 7
    const pinTrim = form.location.pincode.trim();
    if (!pinTrim || !isValidIndianPincode(pinTrim)) {
      const pinErr = !pinTrim ? 'Pincode is required' : 'Please enter a valid 6-digit Indian pincode.';
      setErrors((prev) => ({ ...prev, pincode: pinErr }));
      toast.error(pinErr);
      return;
    }

    const check = validateAllAddPropertySteps(form, { isEditing, indianStates });
    if (check.firstInvalidStep !== null) {
      setErrors(check.errors);
      setCurrentStep(check.firstInvalidStep);
      const firstMsg = Object.values(check.errors)[0];
      if (firstMsg) toast.error(firstMsg);
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setErrors({});
    setPublishError(null);
    setFailedPhotoCount(0);
    setSubmitting(true);
    setUploadStatusText(isEditing ? 'Saving property changes…' : 'Creating property listing…');

    const isRejectedResubmit = isEditing && verificationStatus === 'REJECTED';

    const result = await submitMobileWizardListing(form, publishProgressRef.current, {
      editListingId: isEditing ? editListingId : null,
      isResubmit: isRejectedResubmit,
      wasPhotoUploadPending,
      removedRemotePhotoIds,
      fileByPhotoId: fileByPhotoIdRef.current,
      onPhotoProgress: (uploaded, total) => {
        setUploadStatusText(`Uploading photos (${uploaded}/${total})…`);
      },
      onPhotoUploaded: (localPhotoId, uploaded) => {
        setForm((prev) => ({
          ...prev,
          photos: prev.photos.map((p) =>
            p.id === localPhotoId
              ? {
                  ...p,
                  uploadedPhotoId: uploaded.id,
                  originalUrl: uploaded.url,
                  previewUrl: uploaded.url || p.previewUrl,
                }
              : p,
          ),
        }));
      },
    });

    setSubmitting(false);
    setUploadStatusText(null);

    if (!result.ok) {
      if (
        result.stage === 'create' &&
        isApiError(result.error) &&
        (result.error.status === 402 ||
          ['QUOTA_EXCEEDED', 'PLAN_REQUIRED'].includes(result.error.code || ''))
      ) {
        setShowQuotaModal(true);
        return;
      }

      if (result.stage === 'photos') {
        setFailedPhotoCount(result.failed);
        const detail = errorMessage(result.error, '');
        const msg = detail
          ? `${result.failed} photo${result.failed > 1 ? 's' : ''} failed to upload: ${detail} Tap Retry Upload to finish.`
          : `${result.failed} photo${result.failed > 1 ? 's' : ''} failed to upload. Tap Retry Upload to finish.`;
        setPublishError(msg);
        toast.error(msg);
        return;
      }

      const msg = errorMessage(result.error, 'Could not submit your property. Please review and try again.');
      setPublishError(msg);
      toast.error(msg);
      return;
    }

    if (!isEditing && draftId) {
      discardWizardDraft(draftId).catch(() => {});
      setDraftId(null);
    }
    setRemovedRemotePhotoIds([]);
    setDirty(false);
    if (!isEditing) {
      void syncOwnerSubscription().catch(() => undefined);
    }
    setCompletedResult({
      listingId: result.listingId,
      verificationStatus: result.verificationStatus,
    });
  };

  const resetForNewProperty = () => {
    setForm(createEmptyAddPropertyForm());
    setCurrentStep(1);
    setErrors({});
    setDirty(false);
    setDraftId(null);
    setPublishError(null);
    setFailedPhotoCount(0);
    setCompletedResult(null);
    publishProgressRef.current = { listingId: null, uploadedKeys: [], uploadedPhotoIds: [], uploadedMediaByKey: {}, replacedRemoteIds: [] };
    fileByPhotoIdRef.current.clear();
  };

  if (loadingEdit) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
        <Loader2 className="mx-auto h-7 w-7 animate-spin text-[#087ed9]" />
        <p className="mt-3 text-sm font-medium text-slate-600">Loading property details…</p>
      </div>
    );
  }

  if (editLoadError) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center">
        <p className="text-base font-semibold text-rose-800">{editLoadError}</p>
        <Link
          href={doneHref}
          className="mt-4 inline-flex items-center justify-center rounded-xl bg-slate-900 px-5 h-10 text-sm font-semibold text-white hover:bg-slate-800"
        >
          {doneLabel}
        </Link>
      </div>
    );
  }

  if (completedResult) {
    const isRejectedResubmit = isEditing && verificationStatus === 'REJECTED';
    return (
      <div
        className="rounded-2xl border border-slate-200 bg-white p-8 sm:p-12 text-center shadow-xs"
        data-testid="add-property-success"
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <CheckCircle2 size={30} />
        </div>
        <h2 className="mt-4 text-2xl font-bold text-slate-900">
          {isRejectedResubmit
            ? 'Listing Resubmitted for Review'
            : isEditing
              ? 'Listing Updated'
              : 'Listing Submitted'}
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
          {isEditing
            ? 'Your property changes and photos have been saved on Restamp.'
            : 'Your property has been submitted for verification and will appear once approved.'}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href={doneHref}
            data-testid="wizard-view-properties-btn"
            className="inline-flex items-center justify-center rounded-xl bg-[#087ed9] px-5 h-11 text-sm font-semibold text-white hover:bg-sky-600 transition"
          >
            {doneLabel}
          </Link>
          {!isEditing && (
            <button
              type="button"
              onClick={resetForNewProperty}
              className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-5 h-11 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Add Another Property
            </button>
          )}
        </div>
      </div>
    );
  }

  const propertyTypesList =
    form.category === 'Commercial' ? (COMMERCIAL_TYPES as readonly string[]) : (RESIDENTIAL_TYPES as readonly string[]);
  const isLand = isLandType(form.propertyType);
  const isRental = isRentalLookingTo(form.lookingTo);
  // Lease is a one-time amount: it keeps the rental terms (deposit, maintenance, duration) but is never monthly rent.
  const isLease = form.lookingTo === 'Lease';
  const isMonthlyRent = isRental && !isLease;
  const priceLabel =
    form.lookingTo === 'Resale'
      ? 'Resale Price'
      : form.lookingTo === 'New'
        ? 'Expected Price'
        : isLease
          ? LEASE_AMOUNT_LABEL
          : 'Monthly Rent';
  const priceHint = formatRupeesHint(form.rent);
  const depositHint = formatRupeesHint(form.securityDeposit);

  const featuresList = showAllFeatures
    ? [...INITIAL_PROPERTY_FEATURES, ...EXTRA_PROPERTY_FEATURES]
    : [...INITIAL_PROPERTY_FEATURES];
  const amenitiesList = showAllAmenities
    ? [...INITIAL_AMENITIES, ...EXTRA_AMENITIES]
    : [...INITIAL_AMENITIES];

  const orderedReviewPhotos = orderPhotosWithCoverFirst(form.photos);
  const activeReviewPhoto = orderedReviewPhotos[reviewPhotoIdx] || orderedReviewPhotos[0] || null;

  return (
    <div className="space-y-5" data-testid="post-property-wizard">
      {/* Resumable Draft Prompt */}
      {!isEditing && resumableDraft && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50/70 px-5 py-4"
          data-testid="resume-draft-banner"
        >
          <div>
            <p className="text-sm font-semibold text-slate-900">
              You have an unfinished property draft{resumableDraft.title ? `: ${resumableDraft.title}` : ''}
            </p>
            <p className="text-xs text-slate-600">
              Saved at Step {resumableDraft.step} of 7
              {resumableDraft.missingPhotos > 0
                ? ` (${resumableDraft.missingPhotos} photo${resumableDraft.missingPhotos > 1 ? 's' : ''} need re-attaching)`
                : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResumeDraft}
              data-testid="resume-draft-btn"
              className="rounded-xl bg-[#087ed9] px-4 h-9 text-xs font-semibold text-white hover:bg-sky-600 transition"
            >
              Resume Draft
            </button>
            <button
              type="button"
              onClick={handleDiscardSavedDraft}
              data-testid="discard-draft-btn"
              className="rounded-xl border border-slate-300 bg-white px-3.5 h-9 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {/* Top Header + Step Progress Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleHeaderBack}
              data-testid="wizard-header-exit-btn"
              className="h-10 w-10 rounded-xl border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 transition"
              aria-label="Exit Add Property"
            >
              <ArrowLeft size={17} />
            </button>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900" data-testid="wizard-step-title">
                {getStepFullLabel(currentStep, form.lookingTo)}
              </h2>
              <p className="text-xs text-slate-500">
                Step {currentStep} of 7{isEditing ? ' · Editing Property' : ''}
              </p>
            </div>
          </div>

          {!isEditing && (
            <button
              type="button"
              onClick={handleSaveDraft}
              disabled={savingDraft}
              data-testid="save-draft-btn"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 h-10 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition"
            >
              {savingDraft ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Saving...
                </>
              ) : savedDraftBadge ? (
                <>
                  <BookmarkCheck size={14} className="text-emerald-600" /> Saved ✓
                </>
              ) : (
                <>
                  <Save size={14} /> Save Draft
                </>
              )}
            </button>
          )}
        </div>

        {/* 7-Step Progress Tabs */}
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2" role="tablist" aria-label="Add property steps">
          {ADD_PROPERTY_STEPS.map((s) => {
            const active = s.step === currentStep;
            const passed = s.step < currentStep;
            return (
              <button
                key={s.step}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`wizard-step-tab-${s.step}`}
                onClick={() => {
                  setErrors({});
                  setCurrentStep(s.step);
                }}
                className={`flex flex-col items-center rounded-xl border px-1.5 py-2 text-center transition ${
                  active
                    ? 'border-[#087ed9] bg-sky-50 text-[#087ed9]'
                    : passed
                      ? 'border-emerald-200 bg-emerald-50/60 text-emerald-700'
                      : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                }`}
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                    active
                      ? 'bg-[#087ed9] text-white'
                      : passed
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {passed ? <Check size={12} /> : s.step}
                </span>
                <span className="mt-1 text-[11px] font-semibold truncate max-w-full">{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Step Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-xs space-y-6">
        {/* ================= STEP 1: BASIC ================= */}
        {currentStep === 1 && (
          <div className="space-y-6" data-testid="wizard-step-1">
            <div>
              <label className="block text-sm font-semibold text-slate-900 mb-2.5">
                Who are you posting this property as? {!isEditing && <span className="text-rose-500">*</span>}
              </label>
              {isEditing ? (
                <div
                  data-testid="posted-as-locked"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
                >
                  <div className="flex items-center gap-2.5">
                    {form.postedAs === 'MEDIATOR' ? (
                      <Users size={16} className="text-amber-700" />
                    ) : (
                      <ShieldCheck size={16} className="text-emerald-700" />
                    )}
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                      {formatPostedByBadge(form.postedAs || 'OWNER')}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <Lock size={13} /> Locked after creation
                  </span>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Who are you posting this property as">
                  {POSTED_AS_OPTIONS.map((opt) => {
                    const selected = form.postedAs === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        data-testid={`posted-as-${opt.value.toLowerCase()}`}
                        onClick={() => {
                          patchForm((prev) => ({
                            ...prev,
                            postedAs: opt.value as PostedAs,
                          }));
                          clearError('postedAs');
                        }}
                        className={`flex items-start gap-3 rounded-xl border p-4 text-left transition cursor-pointer ${
                          selected
                            ? 'border-[#087ed9] bg-sky-50/70 ring-1 ring-[#087ed9]'
                            : errors.postedAs
                              ? 'border-rose-300 bg-rose-50/20 hover:border-slate-300'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                            selected
                              ? 'bg-[#087ed9] text-white'
                              : opt.value === 'MEDIATOR'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {opt.value === 'MEDIATOR' ? <Users size={18} /> : <ShieldCheck size={18} />}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900">{opt.title}</p>
                          <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">{opt.description}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
              {errors.postedAs && (
                <p data-testid="error-posted-as" className="mt-2 text-xs font-medium text-rose-600">
                  {errors.postedAs}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-900 mb-2.5">
                You&apos;re looking to?
              </label>
              <div className="flex flex-wrap gap-2">
                {LOOKING_TO_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    data-testid={`looking-to-${opt}`}
                    onClick={() => handleSelectLookingTo(opt)}
                    className={chipCls(form.lookingTo === opt)}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-900 mb-2.5">
                Property Category
              </label>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    data-testid={`category-${cat}`}
                    onClick={() => handleSelectCategory(cat)}
                    className={chipCls(form.category === cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-900 mb-2.5">
                Property Type <span className="text-rose-500">*</span>
              </label>
              <div className="flex flex-wrap gap-2">
                {propertyTypesList.map((ptype) => (
                  <button
                    key={ptype}
                    type="button"
                    data-testid={`property-type-${ptype}`}
                    onClick={() => handleSelectPropertyType(ptype)}
                    className={chipCls(form.propertyType === ptype)}
                  >
                    {ptype}
                  </button>
                ))}
              </div>
              {errors.propertyType && (
                <p className="mt-2 text-xs font-medium text-rose-600">{errors.propertyType}</p>
              )}
            </div>

            {form.category === 'Residential' && !isLand && (
              <div>
                <label className="block text-sm font-semibold text-slate-900 mb-2.5">
                  BHK Configuration <span className="text-rose-500">*</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {BHK_OPTIONS.map((bhk) => (
                    <button
                      key={bhk}
                      type="button"
                      data-testid={`bhk-${bhk}`}
                      onClick={() => {
                        patchForm((prev) => ({ ...prev, bhk }));
                        clearError('bhk');
                      }}
                      className={chipCls(form.bhk === bhk)}
                    >
                      {bhk}
                    </button>
                  ))}
                </div>
                {errors.bhk && (
                  <p className="mt-2 text-xs font-medium text-rose-600">{errors.bhk}</p>
                )}
              </div>
            )}

            <div className="border-t border-slate-100 pt-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">Contact Details</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Phone Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="tel"
                    value={form.contactPhone}
                    onChange={(e) => {
                      patchForm((prev) => ({ ...prev, contactPhone: e.target.value }));
                      clearError('contactPhone');
                    }}
                    placeholder="e.g. +91 98401 23456"
                    data-testid="contact-phone-input"
                    className={inputCls(Boolean(errors.contactPhone))}
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    {form.postedAs === 'MEDIATOR'
                      ? 'Verified buyers/tenants will reach you on this property contact number.'
                      : 'Verified buyers/tenants will reach you on this number.'}
                  </p>
                  {errors.contactPhone && (
                    <p className="mt-1 text-xs font-medium text-rose-600">{errors.contactPhone}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={form.contactEmail}
                    onChange={(e) => {
                      patchForm((prev) => ({ ...prev, contactEmail: e.target.value }));
                      clearError('contactEmail');
                    }}
                    placeholder="e.g. owner@example.com"
                    data-testid="contact-email-input"
                    className={inputCls(Boolean(errors.contactEmail))}
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Optional. Official rental agreement and inspection reports will be emailed.
                  </p>
                  {errors.contactEmail && (
                    <p className="mt-1 text-xs font-medium text-rose-600">{errors.contactEmail}</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= STEP 2: LOCATION ================= */}
        {currentStep === 2 && (
          <div className="space-y-5" data-testid="wizard-step-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* State / Union Territory */}
              <div className="relative">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  State / Union Territory <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.location.state}
                  onFocus={() => setStateInputFocused(true)}
                  onBlur={() => window.setTimeout(() => setStateInputFocused(false), 180)}
                  onChange={(e) => {
                    const val = e.target.value;
                    patchLocation((prev) => selectStateCascade(prev, val, '', indianStates));
                    clearError('state');
                  }}
                  placeholder="Type to search, e.g. Tamil Nadu"
                  data-testid="location-state-input"
                  className={inputCls(Boolean(errors.state))}
                />
                {errors.state && <p className="mt-1 text-xs font-medium text-rose-600">{errors.state}</p>}

                {stateInputFocused && (localStateMatches.length > 0 || remoteStates.length > 0) && (
                  <div className="absolute left-0 right-0 top-[68px] z-20 max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg divide-y divide-slate-100">
                    {localStateMatches.map((st) => (
                      <button
                        key={st.code}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          patchLocation((prev) => selectStateCascade(prev, st.name, st.code, indianStates));
                          clearError('state');
                          setStateInputFocused(false);
                        }}
                        className="w-full px-3.5 py-2 text-left text-sm hover:bg-sky-50 flex items-center justify-between"
                      >
                        <span className="font-medium text-slate-900">{st.name}</span>
                        <span className="text-xs text-slate-400">{st.code}</span>
                      </button>
                    ))}
                    {localStateMatches.length === 0 &&
                      remoteStates.map((st) => (
                        <button
                          key={st.place_id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            patchLocation((prev) => selectStateCascade(prev, st.state, st.state_code, indianStates));
                            clearError('state');
                            setStateInputFocused(false);
                          }}
                          className="w-full px-3.5 py-2 text-left text-sm hover:bg-sky-50"
                        >
                          <span className="font-medium text-slate-900">{st.state}</span>
                        </button>
                      ))}
                  </div>
                )}
              </div>

              {/* District (always editable like mobile, gated suggestions on State) */}
              <div className="relative">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  District <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    ref={districtInputRef}
                    type="text"
                    value={form.location.district}
                    onFocus={() => {
                      if (districtBlurTimerRef.current) {
                        window.clearTimeout(districtBlurTimerRef.current);
                        districtBlurTimerRef.current = null;
                      }
                      setDistrictInputFocused(true);
                    }}
                    onBlur={(e) => {
                      // Keep the list open while keyboard focus moves into its options.
                      if ((e.relatedTarget as HTMLElement | null)?.closest?.('[data-district-dropdown]')) return;
                      if (districtBlurTimerRef.current) window.clearTimeout(districtBlurTimerRef.current);
                      districtBlurTimerRef.current = window.setTimeout(() => {
                        districtBlurTimerRef.current = null;
                        if (document.activeElement !== districtInputRef.current) {
                          setDistrictInputFocused(false);
                        }
                      }, 180);
                    }}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (districtBlurTimerRef.current) {
                        window.clearTimeout(districtBlurTimerRef.current);
                        districtBlurTimerRef.current = null;
                      }
                      // A pick closes the list but keeps DOM focus here, so typing must reopen it.
                      setDistrictInputFocused(true);
                      patchLocation((prev) => selectDistrictCascade(prev, val));
                      clearError('district');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setDistrictInputFocused(false);
                      } else if (e.key === 'ArrowDown' && districtSuggestions.length > 0) {
                        e.preventDefault();
                        const firstBtn = document.querySelector<HTMLButtonElement>(
                          '[data-district-dropdown] [data-testid="location-district-option"]',
                        );
                        firstBtn?.focus();
                      }
                    }}
                    placeholder={
                      form.location.state.trim()
                        ? 'Type to search districts, e.g. Chennai'
                        : 'Select a state first'
                    }
                    data-testid="location-district-input"
                    className={inputCls(Boolean(errors.district))}
                  />
                  {(districtSearching || locationBusy) && (
                    <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-slate-400" />
                  )}
                </div>
                {form.location.state.trim() && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Suggestions are restricted to {form.location.state.trim()}.
                  </p>
                )}
                {errors.district && <p className="mt-1 text-xs font-medium text-rose-600">{errors.district}</p>}

                {districtInputFocused && districtSuggestions.length > 0 && (
                  <div
                    data-testid="location-district-suggestions"
                    data-district-dropdown=""
                    onBlur={(e) => {
                      const next = e.relatedTarget as HTMLElement | null;
                      if (next?.closest?.('[data-district-dropdown]') || next === districtInputRef.current) return;
                      setDistrictInputFocused(false);
                    }}
                    className="absolute left-0 right-0 top-[68px] z-20 max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg divide-y divide-slate-100">
                    {districtSuggestions.map((d, idx) => (
                      <button
                        key={`${d.place_id}-${d.district}`}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handlePickDistrictSuggestion(d)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            setDistrictInputFocused(false);
                            districtInputRef.current?.focus();
                          } else if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            const btns = Array.from(
                              document.querySelectorAll<HTMLButtonElement>(
                                '[data-district-dropdown] [data-testid="location-district-option"]',
                              ),
                            );
                            btns[idx + 1]?.focus();
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            if (idx === 0) {
                              districtInputRef.current?.focus();
                            } else {
                              const btns = Array.from(
                                document.querySelectorAll<HTMLButtonElement>(
                                  '[data-district-dropdown] [data-testid="location-district-option"]',
                                ),
                              );
                              btns[idx - 1]?.focus();
                            }
                          }
                        }}
                        data-testid="location-district-option"
                        className="w-full px-3.5 py-2 text-left text-sm hover:bg-sky-50 focus:bg-sky-50 focus:outline-none"
                      >
                        <p className="font-medium text-slate-900">{d.district}</p>
                        {d.description && <p className="text-xs text-slate-500">{d.description}</p>}
                      </button>
                    ))}
                  </div>
                )}
                {districtInputFocused &&
                  !districtSearching &&
                  districtSuggestions.length === 0 &&
                  districtLookup !== 'idle' &&
                  form.location.state.trim() &&
                  form.location.district.trim() && (
                    <div
                      role="status"
                      data-testid="location-district-empty"
                      className="absolute left-0 right-0 top-[68px] z-20 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-500 shadow-lg"
                    >
                      {districtLookup === 'error'
                        ? 'Could not load districts. You can keep typing the district name.'
                        : 'No districts found'}
                    </div>
                  )}
              </div>

              {/* Locality */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Locality <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  maxLength={255}
                  value={form.location.locality}
                  onChange={(e) => {
                    patchLocation((prev) => ({ ...prev, locality: e.target.value }));
                    clearError('locality');
                    clearError('addressLine');
                  }}
                  placeholder="e.g. Medavakkam, Alwarpet, Indiranagar"
                  data-testid="location-locality-input"
                  className={inputCls(Boolean(errors.locality))}
                />
                {errors.locality && <p className="mt-1 text-xs font-medium text-rose-600">{errors.locality}</p>}
              </div>

              {/* PIN Code */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  PIN Code <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={form.location.pincode}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                    patchLocation((prev) => ({ ...prev, pincode: digits }));
                    clearError('pincode');
                  }}
                  placeholder="e.g. 600018"
                  data-testid="location-pincode-input"
                  className={inputCls(Boolean(errors.pincode))}
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  6-digit PIN code of the selected location. Required before publishing.
                </p>
                {errors.pincode && <p className="mt-1 text-xs font-medium text-rose-600">{errors.pincode}</p>}
              </div>

              {/* Sub Locality */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Sub Locality (Optional)
                </label>
                <input
                  type="text"
                  maxLength={255}
                  value={form.location.subLocality}
                  onChange={(e) => {
                    patchLocation((prev) => ({ ...prev, subLocality: e.target.value }));
                    clearError('subLocality');
                    clearError('addressLine');
                  }}
                  placeholder="e.g. 5th Avenue, Shanthi Colony"
                  className={inputCls(Boolean(errors.subLocality))}
                />
                {errors.subLocality && <p className="mt-1 text-xs font-medium text-rose-600">{errors.subLocality}</p>}
              </div>

              {/* Society / Project Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {form.lookingTo === 'New' ? 'Project / Society Name' : 'Apartment / Society (Optional)'}
                </label>
                <input
                  type="text"
                  maxLength={255}
                  value={form.location.societyName}
                  onChange={(e) => {
                    patchLocation((prev) => ({ ...prev, societyName: e.target.value }));
                    clearError('societyName');
                    clearError('addressLine');
                  }}
                  placeholder={form.lookingTo === 'New' ? 'e.g. Casagrand Primrose' : 'e.g. Green Acres Residency'}
                  className={inputCls(Boolean(errors.societyName))}
                />
                {errors.societyName && <p className="mt-1 text-xs font-medium text-rose-600">{errors.societyName}</p>}
              </div>

              {/* House No */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  House No. (Optional)
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={form.location.houseNo}
                  onChange={(e) => {
                    patchLocation((prev) => ({ ...prev, houseNo: e.target.value }));
                    clearError('houseNo');
                    clearError('addressLine');
                  }}
                  placeholder="e.g. Flat 402, Block B"
                  className={inputCls(Boolean(errors.houseNo))}
                />
                {errors.houseNo && <p className="mt-1 text-xs font-medium text-rose-600">{errors.houseNo}</p>}
              </div>

              {/* Landmark */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Landmark (Optional)
                </label>
                <input
                  type="text"
                  maxLength={255}
                  value={form.location.landmark}
                  onChange={(e) => {
                    patchLocation((prev) => ({ ...prev, landmark: e.target.value }));
                    clearError('landmark');
                  }}
                  placeholder="e.g. Opposite Tower Park"
                  className={inputCls(Boolean(errors.landmark))}
                />
                {errors.landmark && <p className="mt-1 text-xs font-medium text-rose-600">{errors.landmark}</p>}
              </div>
            </div>

            {errors.addressLine && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                <AlertCircle size={15} className="shrink-0" />
                <span>{errors.addressLine}</span>
              </div>
            )}

            {/* Map Location Picker Card */}
            <div className="border-t border-slate-100 pt-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="block text-sm font-semibold text-slate-900">
                    Map Location {isEditing ? '' : <span className="text-rose-500">*</span>}
                  </label>
                  <p className="text-xs text-slate-500">
                    {isCompleteLocation(form.location)
                      ? `Status: Confirmed · ${form.location.latitude?.toFixed(5)}, ${form.location.longitude?.toFixed(5)}`
                      : isEditing
                        ? 'No map location saved yet'
                        : 'Location status: NOT SELECTED'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLocationPickerModal(true)}
                  data-testid="open-location-picker-btn"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#087ed9] px-4 h-10 text-xs sm:text-sm font-semibold text-white hover:bg-sky-600 transition"
                >
                  <MapPin size={15} />
                  {isCompleteLocation(form.location) ? 'Change Map Location' : 'Set Map Location'}
                </button>
              </div>

              <PropertyLocationMap
                latitude={form.location.latitude}
                longitude={form.location.longitude}
                formattedAddress={form.location.formattedAddress}
                height={200}
              />

              {errors.mapLocation && (
                <div
                  className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                  data-testid="map-location-error"
                >
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{errors.mapLocation}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= STEP 3: DETAILS ================= */}
        {currentStep === 3 && (
          <div className="space-y-6" data-testid="wizard-step-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Property Name
              </label>
              <input
                type="text"
                maxLength={120}
                value={form.propertyName}
                onChange={(e) => patchForm((prev) => ({ ...prev, propertyName: e.target.value }))}
                placeholder="e.g. Sunrise Residency"
                data-testid="property-name-input"
                className={inputCls()}
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Shown as the title of your ad. Leave empty to use the BHK and property type.
              </p>
            </div>

            {!isLand && (
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900">Room Details</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-2">Bedrooms</label>
                    <div className="flex flex-wrap gap-1.5">
                      {BEDROOMS_OPTIONS.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            patchForm((prev) => ({ ...prev, bedrooms: prev.bedrooms === opt ? '' : opt }))
                          }
                          className={chipCls(form.bedrooms === opt)}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-2">Bathrooms</label>
                    <div className="flex flex-wrap gap-1.5">
                      {BATHROOMS_OPTIONS.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            patchForm((prev) => ({ ...prev, bathrooms: prev.bathrooms === opt ? '' : opt }))
                          }
                          className={chipCls(form.bathrooms === opt)}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-2">Balconies</label>
                    <div className="flex flex-wrap gap-1.5">
                      {BALCONIES_OPTIONS.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            patchForm((prev) => ({ ...prev, balconies: prev.balconies === opt ? '' : opt }))
                          }
                          className={chipCls(form.balconies === opt)}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-4">
              <h3 className="text-sm font-bold text-slate-900">Area Details</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Carpet Area (sq.ft) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={form.carpetArea}
                      onChange={(e) => {
                        patchForm((prev) => ({ ...prev, carpetArea: sanitizeDecimalInput(e.target.value) }));
                        clearError('carpetArea');
                      }}
                      placeholder="e.g. 1200"
                      data-testid="carpet-area-input"
                      className={`${inputCls(Boolean(errors.carpetArea))} pr-12`}
                    />
                    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                      sq.ft
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">Usable net floor area inside the walls.</p>
                  {errors.carpetArea && (
                    <p className="mt-1 text-xs font-medium text-rose-600">{errors.carpetArea}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Built-up Area (Optional)
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={form.builtUpArea}
                      onChange={(e) => {
                        patchForm((prev) => ({ ...prev, builtUpArea: sanitizeDecimalInput(e.target.value) }));
                        clearError('builtUpArea');
                      }}
                      placeholder="e.g. 1380"
                      className={`${inputCls(Boolean(errors.builtUpArea))} pr-12`}
                    />
                    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                      sq.ft
                    </span>
                  </div>
                  {errors.builtUpArea && (
                    <p className="mt-1 text-xs font-medium text-rose-600">{errors.builtUpArea}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Super Built-up (Optional)
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={form.superBuiltUpArea}
                      onChange={(e) => {
                        patchForm((prev) => ({
                          ...prev,
                          superBuiltUpArea: sanitizeDecimalInput(e.target.value),
                        }));
                        clearError('superBuiltUpArea');
                      }}
                      placeholder="e.g. 1550"
                      className={`${inputCls(Boolean(errors.superBuiltUpArea))} pr-12`}
                    />
                    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                      sq.ft
                    </span>
                  </div>
                  {errors.superBuiltUpArea && (
                    <p className="mt-1 text-xs font-medium text-rose-600">{errors.superBuiltUpArea}</p>
                  )}
                </div>
              </div>
            </div>

            {!isLand && (
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900">Floor Details</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Total Floors in Building <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={form.totalFloors}
                      onChange={(e) => {
                        patchForm((prev) => ({ ...prev, totalFloors: e.target.value.replace(/\D/g, '') }));
                        clearError('totalFloors');
                      }}
                      placeholder="e.g. 8"
                      data-testid="total-floors-input"
                      className={inputCls(Boolean(errors.totalFloors))}
                    />
                    {errors.totalFloors && (
                      <p className="mt-1 text-xs font-medium text-rose-600">{errors.totalFloors}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Property on Floor <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      maxLength={10}
                      value={form.floorOn}
                      onChange={(e) => {
                        patchForm((prev) => ({ ...prev, floorOn: e.target.value }));
                        clearError('floorOn');
                      }}
                      placeholder="e.g. 3"
                      data-testid="floor-on-input"
                      className={inputCls(Boolean(errors.floorOn))}
                    />
                    {errors.floorOn && (
                      <p className="mt-1 text-xs font-medium text-rose-600">{errors.floorOn}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-2">
                      Duplex Property?
                    </label>
                    <div className="flex gap-2">
                      {(['Yes', 'No'] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            patchForm((prev) => ({ ...prev, duplex: prev.duplex === opt ? '' : opt }))
                          }
                          className={chipCls(form.duplex === opt)}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Availability Status
                </label>
                <div className="flex flex-wrap gap-2">
                  {AVAILABILITY_STATUS_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        patchForm((prev) => ({
                          ...prev,
                          availabilityStatus: prev.availabilityStatus === opt ? '' : opt,
                        }))
                      }
                      className={chipCls(form.availabilityStatus === opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Property Age
                </label>
                <div className="flex flex-wrap gap-2">
                  {PROPERTY_AGE_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        patchForm((prev) => ({ ...prev, propertyAge: prev.propertyAge === opt ? '' : opt }))
                      }
                      className={chipCls(form.propertyAge === opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {!isLand && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-2">
                    Furnishing
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {FURNISHING_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          patchForm((prev) => ({ ...prev, furnishing: prev.furnishing === opt ? '' : opt }))
                        }
                        className={chipCls(form.furnishing === opt)}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Property Facing
                </label>
                <div className="flex flex-wrap gap-2">
                  {PROPERTY_FACING_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        patchForm((prev) => ({ ...prev, facing: prev.facing === opt ? '' : opt }))
                      }
                      className={chipCls(form.facing === opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* RERA Registration */}
            <div className="border-t border-slate-100 pt-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">RERA Registration</h3>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Does this property have a RERA registration?
                </label>
                <div className="flex gap-2">
                  {(['Yes', 'No'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      data-testid={`rera-option-${opt}`}
                      onClick={() => {
                        const nextVal = form.hasRera === opt ? '' : opt;
                        patchForm((prev) => ({
                          ...prev,
                          hasRera: nextVal,
                          reraNumber: nextVal === 'Yes' ? prev.reraNumber : '',
                        }));
                        clearError('reraNumber');
                      }}
                      className={chipCls(form.hasRera === opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {form.hasRera === 'Yes' && (
                <div className="max-w-md">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Enter RERA Registration Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={form.reraNumber}
                    onChange={(e) => {
                      patchForm((prev) => ({ ...prev, reraNumber: e.target.value.toUpperCase() }));
                      clearError('reraNumber');
                    }}
                    placeholder="e.g. TN/29/Building/0007/2017"
                    data-testid="rera-number-input"
                    className={inputCls(Boolean(errors.reraNumber))}
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    As printed on the RERA certificate. Only the format is checked here.
                  </p>
                  {errors.reraNumber && (
                    <p className="mt-1 text-xs font-medium text-rose-600">{errors.reraNumber}</p>
                  )}
                </div>
              )}
            </div>

            {/* Listing Status Note */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="block text-xs font-semibold text-slate-600">Listing Status</span>
                <span className="text-[11px] text-slate-500">
                  New listings are checked by Restamp before they go live to buyers.
                </span>
              </div>
              <span className="text-xs font-semibold text-slate-900">
                {isEditing ? 'Under review after changes' : 'Pending verification'}
              </span>
            </div>
          </div>
        )}

        {/* ================= STEP 4: PRICING ================= */}
        {currentStep === 4 && (
          <div className="space-y-6" data-testid="wizard-step-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {priceLabel} <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">
                    ₹
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={form.rent}
                    onChange={(e) => {
                      patchForm((prev) => ({ ...prev, rent: e.target.value.replace(/\D/g, '') }));
                      clearError('rent');
                    }}
                    placeholder={isMonthlyRent ? 'e.g. 25000' : isLease ? 'e.g. 1000000' : 'e.g. 7500000'}
                    data-testid="price-input"
                    className={`${inputCls(Boolean(errors.rent))} pl-7 ${isMonthlyRent ? 'pr-16' : ''}`}
                  />
                  {isMonthlyRent && (
                    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                      / month
                    </span>
                  )}
                </div>
                {priceHint ? (
                  <p className="mt-1 text-[11px] font-medium text-[#087ed9]">{priceHint}</p>
                ) : (
                  <p className="mt-1 text-[11px] text-slate-500">
                    {isMonthlyRent
                      ? 'Enter expected monthly rent in rupees'
                      : isLease
                        ? 'One-time lease amount, e.g. 1000000 for 10 Lakhs'
                        : 'e.g. 7500000 for 75 Lakhs'}
                  </p>
                )}
                {errors.rent && <p className="mt-1 text-xs font-medium text-rose-600">{errors.rent}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {isRental ? (
                    <>
                      Security Deposit <span className="text-rose-500">*</span>
                    </>
                  ) : (
                    'Booking / Token Amount (Optional)'
                  )}
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">
                    ₹
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={form.securityDeposit}
                    onChange={(e) => {
                      patchForm((prev) => ({ ...prev, securityDeposit: e.target.value.replace(/\D/g, '') }));
                      clearError('securityDeposit');
                    }}
                    placeholder="e.g. 100000"
                    data-testid="security-deposit-input"
                    className={`${inputCls(Boolean(errors.securityDeposit))} pl-7`}
                  />
                </div>
                {depositHint ? (
                  <p className="mt-1 text-[11px] font-medium text-[#087ed9]">{depositHint}</p>
                ) : (
                  <p className="mt-1 text-[11px] text-slate-500">
                    {isMonthlyRent
                      ? 'Typically 4 to 10 months of monthly rent'
                      : isLease
                        ? 'Refundable deposit, kept separate from the lease amount'
                        : 'Advance booking deposit'}
                  </p>
                )}
                {errors.securityDeposit && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{errors.securityDeposit}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Maintenance Charges
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">
                    ₹
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={form.maintenance}
                    onChange={(e) => {
                      patchForm((prev) => ({ ...prev, maintenance: e.target.value.replace(/\D/g, '') }));
                      clearError('maintenance');
                    }}
                    placeholder="e.g. 3000"
                    className={`${inputCls(Boolean(errors.maintenance))} pl-7`}
                  />
                </div>
                {errors.maintenance && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{errors.maintenance}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Maintenance Frequency
                </label>
                <div className="flex flex-wrap gap-2">
                  {MAINTENANCE_FREQUENCY_OPTIONS.map((freq) => (
                    <button
                      key={freq}
                      type="button"
                      onClick={() =>
                        patchForm((prev) => ({
                          ...prev,
                          maintenanceFreq: prev.maintenanceFreq === freq ? '' : freq,
                        }))
                      }
                      className={chipCls(form.maintenanceFreq === freq)}
                    >
                      {freq}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                {form.lookingTo === 'Resale' || form.lookingTo === 'New'
                  ? 'Price Negotiable?'
                  : isLease
                    ? 'Lease Amount Negotiable?'
                    : 'Rent Negotiable?'}
              </label>
              <div className="flex gap-2">
                {(['Yes', 'No'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() =>
                      patchForm((prev) => ({ ...prev, negotiable: prev.negotiable === opt ? '' : opt }))
                    }
                    className={chipCls(form.negotiable === opt)}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                {form.lookingTo === 'New' ? 'Possession / Available From' : 'Available From'}{' '}
                {isRental && <span className="text-rose-500">*</span>}
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {AVAILABLE_FROM_QUICK_CHIPS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    data-testid={`available-from-${opt}`}
                    onClick={() => {
                      patchForm((prev) => ({
                        ...prev,
                        availableFrom: prev.availableFrom === opt ? '' : opt,
                      }));
                      clearError('availableFrom');
                    }}
                    className={chipCls(form.availableFrom === opt)}
                  >
                    {opt}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setShowAvailableFromModal(true)}
                  className={chipCls(
                    Boolean(
                      form.availableFrom &&
                        !(AVAILABLE_FROM_QUICK_CHIPS as readonly string[]).includes(form.availableFrom),
                    ),
                  )}
                >
                  {form.availableFrom &&
                  !(AVAILABLE_FROM_QUICK_CHIPS as readonly string[]).includes(form.availableFrom)
                    ? form.availableFrom
                    : 'More options'}
                </button>
              </div>
              {errors.availableFrom && (
                <p className="mt-1.5 text-xs font-medium text-rose-600">{errors.availableFrom}</p>
              )}
            </div>

            {isRental && (
              <div className="border-t border-slate-100 pt-5 space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-2">
                    Tenant Preference
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {TENANT_PREFERENCES.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          patchForm((prev) => ({ ...prev, tenantPref: prev.tenantPref === opt ? '' : opt }))
                        }
                        className={chipCls(form.tenantPref === opt)}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="text-sm font-bold text-slate-900">{isLease ? 'Lease Terms (Optional)' : 'Agreement Terms (Optional)'}</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-2">
                        Lock-in Period
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {LOCK_IN_OPTIONS.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() =>
                              patchForm((prev) => ({
                                ...prev,
                                lockInPeriod: prev.lockInPeriod === opt ? '' : opt,
                              }))
                            }
                            className={chipCls(form.lockInPeriod === opt)}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-2">
                        {isLease ? 'Lease Duration' : 'Preferred Agreement Duration'}
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {(isLease ? LEASE_DURATIONS : AGREEMENT_DURATIONS).map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() =>
                              patchForm((prev) => ({
                                ...prev,
                                agreementDuration: prev.agreementDuration === opt ? '' : opt,
                              }))
                            }
                            className={chipCls(form.agreementDuration === opt)}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= STEP 5: PHOTOS & DETAILS ================= */}
        {currentStep === 5 && (
          <div className="space-y-6" data-testid="wizard-step-5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={handlePhotosPicked}
              data-testid="photo-file-input"
              className="hidden"
            />

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <label className="block text-sm font-semibold text-slate-900">
                    Add Property Photos <span className="text-rose-500">*</span>
                  </label>
                  <p className="text-xs text-slate-500">
                    JPG, PNG, or WEBP, max 1 MB per photo ({form.photos.length}/{MAX_PHOTOS} photos). Large images are compressed automatically; cover photo is shown first.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPhotoCategoryModal(true)}
                  disabled={form.photos.length >= MAX_PHOTOS}
                  data-testid="add-photo-btn"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#087ed9] px-4 h-10 text-xs sm:text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-50 transition"
                >
                  <ImagePlus size={15} /> Add Photos
                </button>
              </div>

              {form.photos.length === 0 ? (
                <button
                  type="button"
                  onClick={() => setShowPhotoCategoryModal(true)}
                  className="w-full rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 py-10 px-6 text-center hover:border-[#087ed9] hover:bg-sky-50/40 transition"
                >
                  <UploadCloud className="mx-auto h-8 w-8 text-slate-400" />
                  <p className="mt-2 text-sm font-semibold text-slate-700">
                    Click to choose photo category &amp; upload images
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Up to 20 photos · Max 1 MB per photo · JPG, PNG, WEBP</p>
                </button>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {form.photos.map((photo, idx) => (
                    <div
                      key={photo.id}
                      className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs"
                      data-testid={`photo-card-${idx}`}
                    >
                      <div className="relative h-40 bg-slate-100">
                        <img
                          src={photo.previewUrl}
                          alt={photo.category}
                          className="h-full w-full object-cover"
                        />
                        {photo.isCover && (
                          <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-slate-900/85 px-2.5 py-1 text-[11px] font-semibold text-white">
                            <Star size={11} className="fill-amber-400 text-amber-400" /> Cover
                          </span>
                        )}
                        {photo.uploadedPhotoId && photo.moderationStatus && (
                          <span
                            className={`absolute left-2.5 bottom-2.5 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              photo.moderationStatus === 'APPROVED'
                                ? 'bg-emerald-600/90 text-white'
                                : photo.moderationStatus === 'REJECTED'
                                  ? 'bg-rose-600/90 text-white'
                                  : 'bg-amber-500/90 text-white'
                            }`}
                          >
                            {photo.moderationStatus === 'APPROVED'
                              ? 'Approved'
                              : photo.moderationStatus === 'REJECTED'
                                ? 'Rejected'
                                : 'Pending review'}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(photo)}
                          className="absolute right-2.5 top-2.5 h-7 w-7 rounded-full bg-white/90 text-rose-600 flex items-center justify-center shadow hover:bg-white"
                          aria-label="Remove photo"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                      <div className="p-3 space-y-2">
                          {photo.moderationStatus === 'REJECTED' && photo.moderationReason && (
                          <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
                            Rejected: {photo.moderationReason}
                          </p>
                        )}
                        {typeof photo.fileSize === 'number' && photo.fileSize > 0 && (
                          <p className="text-[10px] font-medium text-slate-400">
                            {photo.fileSize >= 1024 * 1024
                              ? `${(photo.fileSize / (1024 * 1024)).toFixed(2)} MB`
                              : `${Math.max(1, Math.round(photo.fileSize / 1024))} KB`}
                          </p>
                        )}
                        <select
                          value={photo.category}
                          onChange={(e) =>
                            handleChangePhotoCategory(photo.id, e.target.value as PhotoCategoryOption)
                          }
                          className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700"
                        >
                          {PHOTO_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMovePhoto(idx, -1)}
                              className="h-7 w-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 disabled:opacity-35"
                              aria-label="Move photo earlier"
                            >
                              <ChevronLeft size={14} />
                            </button>
                            <button
                              type="button"
                              disabled={idx === form.photos.length - 1}
                              onClick={() => handleMovePhoto(idx, 1)}
                              className="h-7 w-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 disabled:opacity-35"
                              aria-label="Move photo later"
                            >
                              <ChevronRight size={14} />
                            </button>
                          </div>
                          {!photo.isCover && (
                            <button
                              type="button"
                              onClick={() => handleSetCoverPhoto(photo.id)}
                              className="rounded-lg border border-slate-200 px-2.5 h-7 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Set Cover
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {errors.photos && (
                <p className="mt-2 text-xs font-medium text-rose-600">{errors.photos}</p>
              )}
            </div>

            {!isLand && (
              <div>
                <label className="block text-sm font-semibold text-slate-900 mb-2">Other Rooms</label>
                <div className="flex flex-wrap gap-2">
                  {OTHER_ROOMS_OPTIONS.map((room) => {
                    const active = form.otherRooms.includes(room);
                    return (
                      <button
                        key={room}
                        type="button"
                        onClick={() =>
                          patchForm((prev) => ({
                            ...prev,
                            otherRooms: active
                              ? prev.otherRooms.filter((r) => r !== room)
                              : [...prev.otherRooms, room],
                          }))
                        }
                        className={chipCls(active)}
                      >
                        {room}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Reserved Parking</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3">
                  <div>
                    <span className="block text-sm font-medium text-slate-700">Covered Parking</span>
                    <span className="text-[11px] text-slate-500">Basement / Stilt reserved slots</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        patchForm((prev) => ({
                          ...prev,
                          coveredParking: Math.max(0, prev.coveredParking - 1),
                        }));
                        clearError('coveredParking');
                      }}
                      className="h-8 w-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50"
                    >
                      <Minus size={14} />
                    </button>
                    <span className="w-6 text-center text-sm font-semibold text-slate-900">
                      {form.coveredParking}
                    </span>
                    <button
                      type="button"
                      disabled={form.coveredParking >= MAX_PARKING_SLOTS}
                      onClick={() => {
                        patchForm((prev) => ({
                          ...prev,
                          coveredParking: Math.min(MAX_PARKING_SLOTS, prev.coveredParking + 1),
                        }));
                        clearError('coveredParking');
                      }}
                      className="h-8 w-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3">
                  <div>
                    <span className="block text-sm font-medium text-slate-700">Open Parking</span>
                    <span className="text-[11px] text-slate-500">Compound / Surface dedicated spots</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        patchForm((prev) => ({
                          ...prev,
                          openParking: Math.max(0, prev.openParking - 1),
                        }));
                        clearError('openParking');
                      }}
                      className="h-8 w-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50"
                    >
                      <Minus size={14} />
                    </button>
                    <span className="w-6 text-center text-sm font-semibold text-slate-900">
                      {form.openParking}
                    </span>
                    <button
                      type="button"
                      disabled={form.openParking >= MAX_PARKING_SLOTS}
                      onClick={() => {
                        patchForm((prev) => ({
                          ...prev,
                          openParking: Math.min(MAX_PARKING_SLOTS, prev.openParking + 1),
                        }));
                        clearError('openParking');
                      }}
                      className="h-8 w-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
              </div>
              {(errors.coveredParking || errors.openParking) && (
                <p className="mt-1.5 text-xs font-medium text-rose-600">
                  {errors.coveredParking || errors.openParking}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm font-semibold text-slate-900">
                  What makes your property unique? <span className="text-rose-500">*</span>
                </label>
                <span className="text-xs text-slate-400">{form.description.length} / 1000 characters</span>
              </div>
              <textarea
                rows={4}
                maxLength={1000}
                value={form.description}
                onChange={(e) => {
                  patchForm((prev) => ({ ...prev, description: e.target.value }));
                  clearError('description');
                }}
                placeholder="Add property description..."
                data-testid="description-input"
                className={`w-full rounded-xl border p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition ${
                  errors.description
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100'
                    : 'border-slate-300 focus:border-[#087ed9] focus:ring-sky-100'
                }`}
              />
              {errors.description && (
                <p className="mt-1 text-xs font-medium text-rose-600">{errors.description}</p>
              )}
            </div>
          </div>
        )}

        {/* ================= STEP 6: AMENITIES & MORE ================= */}
        {currentStep === 6 && (
          <div className="space-y-6" data-testid="wizard-step-6">
            <div>
              <label className="block text-sm font-semibold text-slate-900 mb-2">Ownership</label>
              <div className="flex flex-wrap gap-2">
                {OWNERSHIP_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() =>
                      patchForm((prev) => ({ ...prev, ownershipType: prev.ownershipType === opt ? '' : opt }))
                    }
                    className={chipCls(form.ownershipType === opt)}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-semibold text-slate-900">Property Features</label>
                <button
                  type="button"
                  onClick={() => setShowAllFeatures((v) => !v)}
                  className="text-xs font-semibold text-[#087ed9] hover:underline"
                >
                  {showAllFeatures ? 'View Less Features' : '+ View More Features'}
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {featuresList.map((feat) => {
                  const active = form.propertyFeatures.includes(feat);
                  return (
                    <button
                      key={feat}
                      type="button"
                      onClick={() =>
                        patchForm((prev) => ({
                          ...prev,
                          propertyFeatures: active
                            ? prev.propertyFeatures.filter((f) => f !== feat)
                            : [...prev.propertyFeatures, feat],
                        }))
                      }
                      className={chipCls(active)}
                    >
                      {feat}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-semibold text-slate-900">Amenities</label>
                <button
                  type="button"
                  onClick={() => setShowAllAmenities((v) => !v)}
                  className="text-xs font-semibold text-[#087ed9] hover:underline"
                >
                  {showAllAmenities ? 'View Less Amenities' : '+ View More Amenities'}
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {amenitiesList.map((amen) => {
                  const active = form.amenities.includes(amen);
                  return (
                    <button
                      key={amen}
                      type="button"
                      onClick={() =>
                        patchForm((prev) => ({
                          ...prev,
                          amenities: active
                            ? prev.amenities.filter((a) => a !== amen)
                            : [...prev.amenities, amen],
                        }))
                      }
                      className={chipCls(active)}
                    >
                      {amen}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 border-t border-slate-100 pt-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">No. of Open Sides</label>
                <div className="flex flex-wrap gap-2">
                  {OPEN_SIDES_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        patchForm((prev) => ({ ...prev, openSides: prev.openSides === opt ? '' : opt }))
                      }
                      className={chipCls(form.openSides === opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">Overlooking</label>
                <div className="flex flex-wrap gap-2">
                  {OVERLOOKING_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        patchForm((prev) => ({ ...prev, overlooking: prev.overlooking === opt ? '' : opt }))
                      }
                      className={chipCls(form.overlooking === opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">Power Backup</label>
                <div className="flex flex-wrap gap-2">
                  {POWER_BACKUP_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        patchForm((prev) => ({ ...prev, powerBackup: prev.powerBackup === opt ? '' : opt }))
                      }
                      className={chipCls(form.powerBackup === opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= STEP 7: REVIEW ================= */}
        {currentStep === 7 && (
          <div className="space-y-6" data-testid="wizard-step-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{formatPropertyTitle(form)}</h3>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 font-semibold text-[#087ed9]">
                    FOR {form.lookingTo.toUpperCase()}
                  </span>
                  <span>{form.category}</span>
                  <span>· {form.propertyType || '—'}</span>
                  {form.bhk && <span>· {form.bhk}</span>}
                  {form.negotiable === 'Yes' && (
                    <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-semibold text-emerald-700">
                      Negotiable
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowEditStepModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 h-9 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Pencil size={13} /> Edit
              </button>
            </div>

            {/* Interactive Photo Gallery Preview + Thumbnail Strip */}
            {orderedReviewPhotos.length > 0 && activeReviewPhoto && (
              <div className="space-y-2.5">
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 h-56 sm:h-72 relative">
                  <img
                    src={activeReviewPhoto.previewUrl}
                    alt={activeReviewPhoto.category}
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute left-3 top-3 rounded-lg bg-slate-900/80 px-2.5 py-1 text-[11px] font-semibold text-white">
                    {activeReviewPhoto.category}
                  </span>
                  <span className="absolute right-3 bottom-3 rounded-lg bg-slate-900/80 px-3 py-1 text-xs font-semibold text-white">
                    {reviewPhotoIdx + 1} of {orderedReviewPhotos.length}
                  </span>
                </div>
                {orderedReviewPhotos.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {orderedReviewPhotos.map((p, idx) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setReviewPhotoIdx(idx)}
                        className={`relative h-16 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                          idx === reviewPhotoIdx ? 'border-[#087ed9]' : 'border-slate-200 opacity-80 hover:opacity-100'
                        }`}
                      >
                        <img src={p.previewUrl} alt={p.category} className="h-full w-full object-cover" />
                        {p.isCover && (
                          <span className="absolute bottom-0.5 left-0.5 rounded bg-slate-900/80 px-1 text-[9px] font-semibold text-white">
                            Cover
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Location + Inline Pincode (Required) */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <h4 className="text-sm font-bold text-slate-900">Location</h4>
                  <p className="text-xs text-slate-600">
                    {[
                      form.location.houseNo,
                      form.location.societyName,
                      form.location.subLocality,
                      form.location.locality,
                      form.location.district,
                      form.location.state,
                    ]
                      .filter(Boolean)
                      .join(', ') || 'Incomplete address'}
                  </p>
                  {form.location.landmark && (
                    <p className="text-xs text-slate-500">Landmark: {form.location.landmark}</p>
                  )}
                  {form.location.formattedAddress && (
                    <p className="text-xs text-slate-500">{form.location.formattedAddress}</p>
                  )}
                  <p className="text-xs font-mono text-slate-500">
                    {isCompleteLocation(form.location)
                      ? `Pin: ${form.location.latitude?.toFixed(5)}, ${form.location.longitude?.toFixed(5)}`
                      : 'Map coordinates not pinned yet'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLocationPickerModal(true)}
                  className="rounded-xl border border-slate-300 bg-white px-3 h-8 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {isCompleteLocation(form.location) ? 'Change' : 'Set Location'}
                </button>
              </div>
              <div className="max-w-xs">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pincode (Required)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={form.location.pincode}
                  onChange={(e) => {
                    patchLocation((prev) => ({
                      ...prev,
                      pincode: e.target.value.replace(/\D/g, '').slice(0, 6),
                    }));
                    clearError('pincode');
                  }}
                  placeholder="6-digit PIN code"
                  data-testid="review-pincode-input"
                  className={inputCls(Boolean(errors.pincode))}
                />
                {errors.pincode && <p className="mt-1 text-xs font-medium text-rose-600">{errors.pincode}</p>}
              </div>
            </div>

            {/* Complete 11-Section Review Grid matching mobile */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                <h4 className="text-sm font-bold text-slate-900 mb-2">Overview</h4>
                <p><span className="text-slate-500">Posted as:</span> <strong>{formatPostedByBadge(form.postedAs || 'OWNER')}</strong></p>
                <p><span className="text-slate-500">Looking to:</span> <strong>{form.lookingTo}</strong></p>
                <p><span className="text-slate-500">Category / Type:</span> <strong>{form.category} · {form.propertyType || '—'}</strong></p>
                {form.bhk && <p><span className="text-slate-500">BHK:</span> <strong>{form.bhk}</strong></p>}
                {form.availabilityStatus && <p><span className="text-slate-500">Availability:</span> <strong>{form.availabilityStatus}</strong></p>}
                {form.propertyAge && <p><span className="text-slate-500">Property Age:</span> <strong>{form.propertyAge}</strong></p>}
                <p><span className="text-slate-500">Phone:</span> <strong>{form.contactPhone || '—'}</strong></p>
                {form.contactEmail && <p><span className="text-slate-500">Email:</span> <strong>{form.contactEmail}</strong></p>}
              </div>

              <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                <h4 className="text-sm font-bold text-slate-900 mb-2">Area, Rooms &amp; Floor Details</h4>
                <p><span className="text-slate-500">Carpet Area:</span> <strong>{form.carpetArea ? `${form.carpetArea} sq.ft` : '—'}</strong></p>
                {form.builtUpArea && <p><span className="text-slate-500">Built-up Area:</span> <strong>{form.builtUpArea} sq.ft</strong></p>}
                {form.superBuiltUpArea && <p><span className="text-slate-500">Super Built-up:</span> <strong>{form.superBuiltUpArea} sq.ft</strong></p>}
                {!isLand && (
                  <>
                    {(form.bedrooms || form.bathrooms || form.balconies) && (
                      <p>
                        <span className="text-slate-500">Rooms:</span>{' '}
                        <strong>
                          {[
                            form.bedrooms ? `${form.bedrooms} Beds` : '',
                            form.bathrooms ? `${form.bathrooms} Baths` : '',
                            form.balconies ? `${form.balconies} Balconies` : '',
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </strong>
                      </p>
                    )}
                    {form.otherRooms.length > 0 && (
                      <p><span className="text-slate-500">Other Rooms:</span> <strong>{form.otherRooms.join(', ')}</strong></p>
                    )}
                    <p><span className="text-slate-500">Floors:</span> <strong>{form.floorOn || '—'} of {form.totalFloors || '—'}</strong></p>
                    {form.duplex && <p><span className="text-slate-500">Duplex:</span> <strong>{form.duplex}</strong></p>}
                    {form.furnishing && <p><span className="text-slate-500">Furnishing:</span> <strong>{form.furnishing}</strong></p>}
                  </>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                <h4 className="text-sm font-bold text-slate-900 mb-2">
                  {isLease ? 'Lease & Deposit' : isRental ? 'Rent & Deposit' : 'Price & Terms'}
                </h4>
                <p><span className="text-slate-500">{priceLabel}:</span> <strong>{priceHint || '—'}</strong></p>
                {form.securityDeposit && (
                  <p>
                    <span className="text-slate-500">{isRental ? 'Security Deposit' : 'Booking / Token Amount'}:</span>{' '}
                    <strong>{depositHint || `₹${form.securityDeposit}`}</strong>
                  </p>
                )}
                {form.maintenance && (
                  <p>
                    <span className="text-slate-500">Maintenance:</span>{' '}
                    <strong>₹{Number(form.maintenance).toLocaleString('en-IN')}{form.maintenanceFreq ? ` / ${form.maintenanceFreq}` : ''}</strong>
                  </p>
                )}
                {form.negotiable && (
                  <p><span className="text-slate-500">Negotiable:</span> <strong>{form.negotiable}</strong></p>
                )}
                {form.availableFrom && <p><span className="text-slate-500">Available From:</span> <strong>{form.availableFrom}</strong></p>}
                {isRental && form.tenantPref && <p><span className="text-slate-500">Tenant Preference:</span> <strong>{form.tenantPref}</strong></p>}
                {isRental && form.lockInPeriod && <p><span className="text-slate-500">Lock-in Period:</span> <strong>{form.lockInPeriod}</strong></p>}
                {isRental && form.agreementDuration && <p><span className="text-slate-500">{isLease ? 'Lease Duration' : 'Agreement Duration'}:</span> <strong>{form.agreementDuration}</strong></p>}
              </div>

              <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                <h4 className="text-sm font-bold text-slate-900 mb-2">Parking, Amenities &amp; More</h4>
                <p><span className="text-slate-500">Ownership:</span> <strong>{form.ownershipType || '—'}</strong></p>
                <p><span className="text-slate-500">Reserved Parking:</span> <strong>{form.coveredParking} Covered, {form.openParking} Open</strong></p>
                {form.facing && <p><span className="text-slate-500">Facing:</span> <strong>{form.facing}</strong></p>}
                {form.hasRera && (
                  <p><span className="text-slate-500">RERA:</span> <strong>{form.hasRera === 'Yes' ? form.reraNumber || 'Yes' : 'No'}</strong></p>
                )}
                {form.openSides && <p><span className="text-slate-500">Open Sides:</span> <strong>{form.openSides}</strong></p>}
                {form.overlooking && <p><span className="text-slate-500">Overlooking:</span> <strong>{form.overlooking}</strong></p>}
                {form.powerBackup && <p><span className="text-slate-500">Power Backup:</span> <strong>{form.powerBackup}</strong></p>}
                <p><span className="text-slate-500">Features:</span> <strong>{form.propertyFeatures.length ? form.propertyFeatures.join(', ') : 'None'}</strong></p>
                <p><span className="text-slate-500">Amenities:</span> <strong>{form.amenities.length ? form.amenities.join(', ') : 'None'}</strong></p>
              </div>
            </div>

            {form.description.trim() && (
              <div className="rounded-xl border border-slate-200 p-4 space-y-1">
                <h4 className="text-sm font-bold text-slate-900">Description</h4>
                <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">{form.description.trim()}</p>
              </div>
            )}

            {publishError && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-700">
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{publishError}</span>
              </div>
            )}
          </div>
        )}

        {/* Bottom Navigation Bar */}
        <div className="border-t border-slate-100 pt-5 flex items-center justify-between gap-3">
          {currentStep > 1 ? (
            <button
              type="button"
              onClick={handleStepBack}
              data-testid="wizard-back-btn"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-5 h-11 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              <ArrowLeft size={16} /> Back
            </button>
          ) : (
            <div />
          )}

          {currentStep < 7 ? (
            <button
              type="button"
              onClick={handleStepNext}
              data-testid="wizard-next-btn"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#087ed9] px-6 h-11 text-sm font-semibold text-white hover:bg-sky-600 transition"
            >
              {currentStep === 1 ? 'Next' : 'Continue'} <ArrowRight size={16} />
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePublishOrUpdate}
              disabled={submitting}
              data-testid="wizard-publish-btn"
              className="inline-flex items-center gap-2 rounded-xl bg-[#087ed9] px-6 h-11 text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-50 transition"
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  {uploadStatusText || 'Publishing...'}
                </>
              ) : failedPhotoCount > 0 ? (
                `Retry Upload (${failedPhotoCount})`
              ) : isEditing ? (
                verificationStatus === 'REJECTED' ? (
                  'Save & Resubmit'
                ) : (
                  'Save Changes'
                )
              ) : (
                'Publish Property'
              )}
            </button>
          )}
        </div>
      </div>

      {/* Location Picker Modal */}
      <LocationPickerModal
        open={showLocationPickerModal}
        initialLocation={form.location}
        onClose={() => setShowLocationPickerModal(false)}
        onConfirm={(nextLoc) => {
          patchForm((prev) => ({ ...prev, location: nextLoc }));
          clearError('mapLocation');
          clearError('state');
          clearError('district');
          clearError('locality');
          clearError('pincode');
          setShowLocationPickerModal(false);
        }}
      />

      {/* Photo Category Selector Modal (before file selection) */}
      {showPhotoCategoryModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          data-testid="photo-category-modal"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Select Photo Category</h3>
              <button
                type="button"
                onClick={() => setShowPhotoCategoryModal(false)}
                className="h-8 w-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500"
              >
                <X size={15} />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {PHOTO_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  data-testid={`photo-category-${cat}`}
                  onClick={() => setSelectedPhotoCategory(cat)}
                  className={chipCls(selectedPhotoCategory === cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPhotoCategoryModal(false)}
                className="rounded-xl border border-slate-200 px-4 h-10 text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="select-photos-proceed-btn"
                onClick={() => {
                  setShowPhotoCategoryModal(false);
                  fileInputRef.current?.click();
                }}
                className="rounded-xl bg-[#087ed9] px-5 h-10 text-sm font-semibold text-white hover:bg-sky-600"
              >
                Select Photos
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Available From Extended Modal */}
      {showAvailableFromModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Select Available From Date</h3>
              <button
                type="button"
                onClick={() => setShowAvailableFromModal(false)}
                className="h-8 w-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500"
              >
                <X size={15} />
              </button>
            </div>
            <div className="space-y-1.5">
              {AVAILABLE_FROM_MODAL_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    patchForm((prev) => ({ ...prev, availableFrom: opt }));
                    clearError('availableFrom');
                    setShowAvailableFromModal(false);
                  }}
                  className={`w-full rounded-xl border px-4 py-2.5 text-left text-sm font-medium ${
                    form.availableFrom === opt
                      ? 'border-[#087ed9] bg-sky-50 text-[#087ed9]'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Step 7 Quick Edit Jump Modal */}
      {showEditStepModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Select Step to Edit</h3>
              <button
                type="button"
                onClick={() => setShowEditStepModal(false)}
                className="h-8 w-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500"
              >
                <X size={15} />
              </button>
            </div>
            <div className="space-y-1.5">
              {ADD_PROPERTY_STEPS.slice(0, 6).map((s) => (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => {
                    setErrors({});
                    setCurrentStep(s.step);
                    setShowEditStepModal(false);
                  }}
                  className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-sky-50 hover:border-[#087ed9]"
                >
                  Step {s.step}: {getStepFullLabel(s.step, form.lookingTo)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Dirty Exit Confirmation Modal */}
      {showExitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">
              {isEditing ? 'Discard Unsaved Changes?' : 'Save Your Progress?'}
            </h3>
            <p className="text-sm text-slate-600">
              {isEditing
                ? 'You have unsaved edits on this property. Leaving now will discard them.'
                : 'You have unsaved changes. Save your draft before leaving?'}
            </p>
            <div className="flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowExitModal(false)}
                className="rounded-xl border border-slate-200 px-4 h-10 text-sm font-semibold text-slate-700"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExitModal(false);
                  router.push(doneHref);
                }}
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 h-10 text-sm font-semibold text-rose-700"
              >
                {isEditing ? 'Discard & Exit' : 'Discard'}
              </button>
              {!isEditing && (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await handleSaveDraft();
                    if (ok) {
                      setShowExitModal(false);
                      router.push(doneHref);
                    }
                  }}
                  className="rounded-xl bg-[#087ed9] px-4 h-10 text-sm font-semibold text-white"
                >
                  Save &amp; Exit
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Listing Limit Reached Modal */}
      {showQuotaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Listing Limit Reached</h3>
            <p className="text-sm text-slate-600">
              Your current plan&apos;s listing quota is full. Upgrade your Owner plan or save this property as a draft.
            </p>
            <div className="flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={async () => {
                  await handleSaveDraft();
                  setShowQuotaModal(false);
                }}
                className="rounded-xl border border-slate-300 px-4 h-10 text-sm font-semibold text-slate-700"
              >
                Save Draft
              </button>
              <Link
                href="/owner/payment"
                className="inline-flex items-center justify-center rounded-xl bg-[#087ed9] px-5 h-10 text-sm font-semibold text-white hover:bg-sky-600"
              >
                Upgrade Plan
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default PostPropertyWizard;
