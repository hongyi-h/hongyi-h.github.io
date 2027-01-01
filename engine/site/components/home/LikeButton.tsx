import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { HeartIcon } from '@heroicons/react/24/outline';
import { HeartIcon as HeartSolidIcon } from '@heroicons/react/24/solid';
import { useMessages } from '@/lib/i18n/useMessages';
import { recall, remember } from '@/lib/storage';

const ABACUS_BASE_URL = 'https://abacus.jasoncameron.dev';
const DEFAULT_LIKE_NAMESPACE = 'hongyi-h.github.io';
const DEFAULT_LIKE_KEY = 'likes';

interface LikeButtonProps {
    namespace?: string;
    counterKey?: string;
}

export default function LikeButton({ namespace, counterKey }: LikeButtonProps) {
    const messages = useMessages();
    const [hasLiked, setHasLiked] = useState(false);
    const [isSubmittingLike, setIsSubmittingLike] = useState(false);
    const [showThanks, setShowThanks] = useState(false);
    const [showLikeError, setShowLikeError] = useState(false);

    const isMountedRef = useRef(true);
    const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const likeNamespace = namespace?.trim() || DEFAULT_LIKE_NAMESPACE;
    const likeKey = counterKey?.trim() || DEFAULT_LIKE_KEY;
    const likeStorageKey = `hongyi-website-liked:${likeNamespace}:${likeKey}`;

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
            if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
        };
    }, []);

    useEffect(() => {
        if (recall(likeStorageKey) === 'true') setHasLiked(true);
    }, [likeStorageKey]);

    const handleLike = async () => {
        if (hasLiked || isSubmittingLike) return;

        setIsSubmittingLike(true);
        setShowLikeError(false);

        try {
            const response = await fetch(
                `${ABACUS_BASE_URL}/hit/${encodeURIComponent(likeNamespace)}/${encodeURIComponent(likeKey)}`,
                { method: 'GET', cache: 'no-store' }
            );

            if (!response.ok) throw new Error(`Request failed with status ${response.status}`);

            const data = (await response.json()) as { value?: unknown };
            if (typeof data?.value !== 'number' || !Number.isFinite(data.value)) {
                throw new Error('Invalid counter response');
            }

            if (!isMountedRef.current) return;

            setHasLiked(true);
            remember(likeStorageKey, 'true');

            setShowThanks(true);
            if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
            feedbackTimerRef.current = setTimeout(() => {
                setShowThanks(false);
            }, 2000);
        } catch {
            if (!isMountedRef.current) return;

            setShowLikeError(true);
            if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
            feedbackTimerRef.current = setTimeout(() => {
                setShowLikeError(false);
            }, 2500);
        } finally {
            if (isMountedRef.current) setIsSubmittingLike(false);
        }
    };

    return (
        <div className="flex justify-center">
            <div className="relative">
                <motion.button
                    type="button"
                    onClick={handleLike}
                    disabled={hasLiked || isSubmittingLike}
                    aria-pressed={hasLiked}
                    aria-busy={isSubmittingLike}
                    whileHover={hasLiked || isSubmittingLike ? undefined : { scale: 1.05 }}
                    whileTap={hasLiked || isSubmittingLike ? undefined : { scale: 0.95 }}
                    className={`flex items-center space-x-2 px-4 py-2 rounded-control-lg font-medium text-sm transition-all duration-200 ${hasLiked
                        ? 'bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-400 cursor-default'
                        : isSubmittingLike
                            ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400 cursor-wait opacity-80'
                            : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-500 hover:bg-red-50 dark:hover:bg-red-950 hover:text-red-700 dark:hover:text-red-400 cursor-pointer'
                        }`}
                >
                    {hasLiked ? <HeartSolidIcon className="h-4 w-4" /> : <HeartIcon className="h-4 w-4" />}
                    <span>{hasLiked ? messages.profile.liked : messages.profile.like}</span>
                </motion.button>

                {/* Thanks / error bubble */}
                <AnimatePresence>
                    {showThanks && (
                        <motion.div
                            initial={{ opacity: 0, y: 10, scale: 0.8 }}
                            animate={{ opacity: 1, y: -10, scale: 1 }}
                            exit={{ opacity: 0, y: -20, scale: 0.8 }}
                            className="absolute top-0 left-1/2 transform -translate-x-1/2 -translate-y-full bg-accent text-on-accent px-4 py-2 rounded-lg text-sm font-medium shadow-lg whitespace-nowrap pointer-events-none"
                        >
                            {messages.profile.thanks} 😊
                            <div className="absolute top-full left-1/2 transform -translate-x-1/2 w-0 h-0 border-l-4 border-r-4 border-t-4 border-transparent border-t-accent"></div>
                        </motion.div>
                    )}
                    {showLikeError && (
                        <motion.div
                            role="status"
                            initial={{ opacity: 0, y: 10, scale: 0.8 }}
                            animate={{ opacity: 1, y: -10, scale: 1 }}
                            exit={{ opacity: 0, y: -20, scale: 0.8 }}
                            className="absolute top-0 left-1/2 transform -translate-x-1/2 -translate-y-full bg-(--bubble) text-(--on-bubble) px-4 py-2 rounded-lg text-sm font-medium shadow-lg whitespace-nowrap pointer-events-none"
                        >
                            {messages.profile.likeError}
                            <div className="absolute top-full left-1/2 transform -translate-x-1/2 w-0 h-0 border-l-4 border-r-4 border-t-4 border-transparent border-t-(--bubble)"></div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
}
