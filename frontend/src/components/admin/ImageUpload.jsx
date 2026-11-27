import React, { useState } from 'react';
import SafeImage from '../SafeImage';
import { settingsApi } from '../../services/api';

const MAX_INPUT_BYTES = 20 * 1024 * 1024;
// Leave room for common PHP upload limits (2 MB) and multipart overhead.
const TARGET_BYTES = 1536 * 1024;
const MAX_DIMENSION = 1400;
const FORMATS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

function readImage(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const image = new Image();
        image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
        image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This image could not be opened. Choose a valid JPEG, PNG or WebP file.')); };
        image.src = url;
    });
}

async function compress(file) {
    const extension = file.name.split('.').pop()?.toLowerCase();
    const type = file.type || ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' })[extension];
    if (!Object.hasOwn(FORMATS, type)) throw new Error('Choose a JPEG, PNG or WebP image.');
    if (!file.size) throw new Error('The selected image is empty.');
    if (file.size > MAX_INPUT_BYTES) throw new Error('Choose an image smaller than 20 MB.');

    const image = await readImage(file);
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (!width || !height) throw new Error('This image has invalid dimensions.');

    // Avoid unnecessary re-encoding and preserve PNG transparency.
    if (file.size <= TARGET_BYTES && Math.max(width, height) <= MAX_DIMENSION) {
        return file.type === type ? file : new File([file], `upload.${FORMATS[type]}`, { type });
    }

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser could not resize the image.');
    let scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
    for (let attempt = 0; attempt < 8; attempt++) {
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        if (type === 'image/jpeg') {
            context.fillStyle = '#ffffff';
            context.fillRect(0, 0, canvas.width, canvas.height);
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, type, 0.82));
        if (!blob || blob.type !== type) {
            // Do not send a file with a misleading extension or MIME type.
            if (file.size <= TARGET_BYTES) return new File([file], `upload.${FORMATS[type]}`, { type });
            throw new Error('This browser cannot resize this image format. Try a smaller original image.');
        }
        if (blob.size <= TARGET_BYTES) return new File([blob], `upload.${FORMATS[type]}`, { type });
        scale *= 0.72;
    }
    throw new Error('Unable to reduce this image to the upload size limit. Try a smaller image.');
}

function uploadError(err) {
    const details = err?.data?.errors?.image;
    if (Array.isArray(details) && details.length) return details.join(' ');
    if (typeof details === 'string') return details;
    if (err?.status === 413) return 'The server rejected the image size. Check PHP upload_max_filesize and post_max_size.';
    if (err?.status === 422 && (!err.data?.message || err.message === 'Request failed with status 422')) {
        return 'The server rejected the image (422). Check the /api/images response in the browser Network tab and PHP upload limits.';
    }
    return err?.message || 'Unable to upload the image. Please try again.';
}

export default function ImageUpload({ value, onChange, onBusy }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [selectedName, setSelectedName] = useState('');
    const upload = async e => {
        const file = e.target.files?.[0];
        if (!file) return;
        e.target.value = '';
        setBusy(true);
        onBusy?.(true);
        setError('');
        setSelectedName('');
        try {
            const res = await settingsApi.upload(await compress(file));
            if (!res?.image_url) throw new Error('The server did not return an image URL.');
            onChange(res.image_url);
            setSelectedName(file.name);
        } catch (err) {
            setError(uploadError(err));
        } finally {
            setBusy(false);
            onBusy?.(false);
        }
    };
    return <div className="space-y-2">
        <SafeImage src={value} alt="Image preview" className="w-32 h-24 object-contain bg-orange-50 rounded-xl border border-orange-100" />
        <input type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" disabled={busy} onChange={upload} className="block text-xs max-w-full" />
        <p className="text-xs text-stone-500">{busy ? 'Preparing and uploading…' : 'JPEG, PNG or WebP. Large images are resized in their original format.'}</p>
        {selectedName && !error && <p className="text-green-700 text-xs" role="status">Uploaded: {selectedName}. Save your changes to apply the image.</p>}
        <button type="button" disabled={busy} className="ui-secondary" onClick={() => { onChange(''); setError(''); setSelectedName(''); }}>Remove image</button>
        {error && <p className="text-red-700 text-xs" role="alert">{error}</p>}
    </div>;
}
