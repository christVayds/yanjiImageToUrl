
// Your Supabase credentials
const SUPABASE_URL = "https://iwkrsfkecrfxxdmhqlfa.supabase.co";
const SUPABASE_KEY = "sb_publishable_bJQfnEw2bnf-R5n64PY_Jw_LF3SnO2D";

// Create Supabase client
const supabaseClient = supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);


const fileInput = document.getElementById("fileInput");
const uploadBtn = document.getElementById("uploadBtn");
const status = document.getElementById("status");
const result = document.getElementById("result");


const MAX_SIZE = 500 * 1024; // 500 KB
const MAX_WIDTH = 1920;
const MAX_HEIGHT = 1920;

rootStyles = getComputedStyle(document.documentElement);
const status_color_green = rootStyles.getPropertyValue('--status-color-green').trim();
const status_color_red = rootStyles.getPropertyValue('--status-color-red').trim();

uploadBtn.addEventListener("click", async () => {

    const file = fileInput.files[0]; 

    if (!file) {
        status.textContent = "Please select an image!";
        status.style.color = status_color_red;
        return;
    }

    // Basic file validation
    if (!file.type.startsWith("image/")) {
        status.textContent = "Images only!";
        status.style.color = status_color_red;
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        status.textContent = "Maximum file size is 5MB!";
        status.style.color = status_color_red;
        return;
    }

    if(file.size > MAX_SIZE) {
        // Compress the image before uploading
        status.style.color = status_color_green;
        status.textContent = "Compressing image..."; 
        console.log("Original:", (file.size / 1024).toFixed(2), "KB");
        const compressedFile = await CompressImage(file);
        file = compressedFile
        console.log("Compressed:", (file.size / 1024).toFixed(2), "KB");
    }

    // Upload the image
    status.style.color = status_color_green;
    status.textContent = "Uploading...";
    uploadBtn.disabled = true;

    // Create a unique filename
    const fileName = crypto.randomUUID() + "_" + file.name;

    // Upload to Supabase Storage
    const { data, error } = await supabaseClient
        .storage
        .from("uploads")
        .upload(fileName, file, {
            upsert: false
        });

    if (error) {
        status.textContent = "Upload failed: " + error.message;
        uploadBtn.disabled = false;
        return;
    }

    // Generate public URL
    const { data: urlData } = supabaseClient
        .storage
        .from("uploads")
        .getPublicUrl(data.path);

    //const imageUrl = urlData.publicUrl;
    
    // Generate your custom website URL
    const imageUrl = `${window.location.origin}/${encodeURIComponent(data.path)}`;

    // Display result
    result.innerHTML = `
        <img src="${urlData.publicUrl}" width="200">
        <br>
        <!---<input id="shareLink" value="${imageUrl}" readonly> --->
        <button id="copyBtn" class="hammersmith-one-regular">Copy Link</button>
    `;

    document.getElementById("copyBtn").addEventListener("click", async () => {
        await navigator.clipboard.writeText(imageUrl);
        status.textContent = "Link copied!";
    });

    status.textContent = "Upload successful!";
    uploadBtn.disabled = false;
});


async function CompressImage(file) {
    return new Promise((resolve, reject) => {

        const image = new Image();
        const reader = new FileReader();

        reader.onload = () => {
            image.src = reader.result;
        };

        reader.onerror = reject;

        image.onload = async () => { 

            let width = image.width;
            let height = image.height;

            // Resize while maintaining aspect ratio
            if (width > MAX_WIDTH || height > MAX_HEIGHT) {
                const ratio = Math.min(
                    MAX_WIDTH / width,
                    MAX_HEIGHT / height
                );

                width = Math.round(width * ratio);
                height = Math.round(height * ratio);
            }

            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;

            const ctx = canvas.getContext("2d");
            ctx.drawImage(image, 0, 0, width, height);

            // Compress until below 500 KB
            let quality = 0.9;
            let blob = null;

            while (quality >= 0.1) {

                blob = await new Promise(resolve => {
                    canvas.toBlob(
                        resolve,
                        "image/jpeg",
                        quality
                    );
                });

                if (!blob) {
                    reject(new Error("Compression failed"));
                    return;
                }

                if (blob.size <= MAX_SIZE) {
                    break;
                }

                quality -= 0.05;
            }

            // If quality is insufficient, resize further
            while (blob.size > MAX_SIZE) {

                width = Math.round(width * 0.85);
                height = Math.round(height * 0.85);

                canvas.width = width;
                canvas.height = height;

                ctx.drawImage(image, 0, 0, width, height);

                blob = await new Promise(resolve => {
                    canvas.toBlob(
                        resolve,
                        "image/jpeg",
                        0.7
                    );
                });

                if (!blob) {
                    reject(new Error("Compression failed"));
                    return;
                }
            }

            const compressedFile = new File(
                [blob],
                file.name.replace(/\.[^.]+$/, ".jpg"),
                { type: "image/jpeg" }
            );

            resolve(compressedFile);
        };

        image.onerror = reject;

        reader.readAsDataURL(file);
    });
}

async function loadImageViewer() {

    const path = decodeURIComponent(
        window.location.pathname.slice(1)
    );

    if (!path) return;

    // Hide the uploader
    document.getElementById("uploader").hidden = true;

    // Get image URL from Supabase
    const { data } = supabaseClient
        .storage
        .from("uploads")
        .getPublicUrl(path);

    const img = document.getElementById("viewImage");

    img.src = data.publicUrl;

    document.getElementById("viewer").hidden = false;
    document.getElementById("viewer").style.display = "flex";

    img.onerror = () => {
        document.getElementById("viewer").innerHTML =
            "<p>Image not found.</p>";
    };
}

loadImageViewer();